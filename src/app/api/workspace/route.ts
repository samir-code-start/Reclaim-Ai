import { verifyServerSession } from "@/lib/firebase/admin";
import { ledgerRequest } from "@/lib/workspace-server";
import { z } from "zod";

export const runtime = "nodejs";

const requestSchema=z.object({
  command:z.enum(["read","save","readHistory"]),
  params:z.object({workspace:z.string().min(1).max(128)}).passthrough(),
});

// Allow envelope + history metadata above the separate 4 MiB snapshot limit.
const maxRequestBytes=4*1024*1024+256*1024;
async function readRequest(req:Request) {
  if (Number(req.headers.get("content-length"))>maxRequestBytes) return undefined;
  const reader=req.body?.getReader();
  if (!reader) return null;
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0, body="";
  try {
    while (true) {
      const chunk=await reader.read();
      if (chunk.done) return JSON.parse(body+decoder.decode());
      size+=chunk.value.byteLength;
      if (size>maxRequestBytes) {
        void reader.cancel().catch(()=>{});
        return undefined;
      }
      body+=decoder.decode(chunk.value,{stream:true});
    }
  } finally { reader.releaseLock(); }
}

export async function POST(req:Request) {
  const user=await verifyServerSession();
  if (!user || user.isAnonymous) return Response.json({error:"Session required"},{status:401});
  const body=await readRequest(req).catch(()=>null);
  if (body===undefined) return Response.json({error:"REQUEST_TOO_LARGE"},{status:413});
  const input=requestSchema.safeParse(body);
  if (!input.success) return Response.json({error:"Invalid request"},{status:400});
  return ledgerRequest(req,user,input.data.command,input.data.params);
}
