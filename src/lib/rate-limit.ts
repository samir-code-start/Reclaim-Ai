import {createHash} from "node:crypto";
export interface RateLimitResult {
  allowed: boolean;
  reason?: "USER_CAP" | "GLOBAL_CAP" | "STORE_UNAVAILABLE";
}

export interface AiUsageLimiter {
  reserve(uid: string): Promise<RateLimitResult>;
}

function parseCap(value: string | undefined, fallback: number): number {
  const n = Number(value ?? fallback);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

// Single-process development only.
class InMemoryDailyLimiter implements AiUsageLimiter {
  private readonly usage = new Map<string, number>();
  private day = "";

  async reserve(uid: string): Promise<RateLimitResult> {
    const today = new Date().toISOString().slice(0, 10);
    if (this.day !== today) {
      this.usage.clear();
      this.day = today;
    }

    const userKey = `user:${uid}`;
    const userCount = this.usage.get(userKey) ?? 0;
    const globalCount = this.usage.get("all") ?? 0;
    const userCap = parseCap(process.env.LLM_USER_DAILY_CALL_CAP, 20);
    const globalCap = parseCap(process.env.LLM_GLOBAL_DAILY_CALL_CAP, 100);

    if (userCount >= userCap) {
      return { allowed: false, reason: "USER_CAP" };
    }
    if (globalCount >= globalCap) {
      return { allowed: false, reason: "GLOBAL_CAP" };
    }

    this.usage.set(userKey, userCount + 1);
    this.usage.set("all", globalCount + 1);
    return { allowed: true };
  }

  reset() {
    this.usage.clear();
    this.day = "";
  }
}

const defaultLimiter = new InMemoryDailyLimiter();

// One Redis hash per UTC day. EVAL serializes the two checks and increments.
const reserveScript = `
local user = tonumber(redis.call("HGET", KEYS[1], ARGV[1]) or "0")
local total = tonumber(redis.call("HGET", KEYS[1], "all") or "0")
if user >= tonumber(ARGV[2]) then return 0 end
if total >= tonumber(ARGV[3]) then return -1 end
redis.call("HSET", KEYS[1], ARGV[1], user+1, "all", total+1)
redis.call("EXPIRE", KEYS[1], 172800)
return 1`;

export async function reserveAiCall(uid: string): Promise<RateLimitResult> {
  const url=process.env.UPSTASH_REDIS_REST_URL;
  const token=process.env.UPSTASH_REDIS_REST_TOKEN;
  const unavailable: RateLimitResult={allowed:false,reason:"STORE_UNAVAILABLE"};
  if (!url && !token && !process.env.VERCEL && process.env.NODE_ENV!=="production")
    return defaultLimiter.reserve(uid);
  if (!url?.startsWith("https://") || !token) return unavailable;
  const user=createHash("sha256").update(uid).digest("hex");
  const day=new Date().toISOString().slice(0,10);
  try {
    const response=await fetch(url,{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(2500),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify(["EVAL",reserveScript,1,"reclaim:ai:"+day,user,
        parseCap(process.env.LLM_USER_DAILY_CALL_CAP,20),parseCap(process.env.LLM_GLOBAL_DAILY_CALL_CAP,100)])
    });
    if (!response.ok) return unavailable;
    const {result}=await response.json();
    if (result===1) return {allowed:true};
    if (result===0 || result===-1) return {allowed:false,reason:result===0?"USER_CAP":"GLOBAL_CAP"};
  } catch { return unavailable; }
  return unavailable;
}

export function resetInMemoryLimiterForTests() {
  defaultLimiter.reset();
}
