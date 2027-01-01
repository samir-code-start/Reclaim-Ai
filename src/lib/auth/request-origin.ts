// Browsers send Origin on POST. Non-browser clients may omit fetch metadata.
export function allowsCookieMutation(req:Request) {
  const site=req.headers.get("sec-fetch-site");
  if (site && site!=="same-origin" && site!=="none") return false;
  const origin=req.headers.get("origin");
  if (origin===null) return true;
  const url=new URL(req.url);
  const host=req.headers.get("host") ?? url.host;
  return origin===url.protocol+"//"+host;
}
