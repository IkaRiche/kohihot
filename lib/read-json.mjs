export async function readBoundedJson(request, maxBytes=12000) {
  const size=request.headers.get('Content-Length');
  if (size!==null && Number(size)>maxBytes) return {status:413,error:'payload_too_large'};
  if (!request.body) return {status:400,error:'invalid_json'};
  const reader=request.body.getReader(), chunks=[];
  let total=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>maxBytes){
        await reader.cancel().catch(()=>{});
        return {status:413,error:'payload_too_large'};
      }
      chunks.push(value);
    }
    const bytes=new Uint8Array(total);
    let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return {data:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))};
  } catch {return {status:400,error:'invalid_json'};}
  finally {reader.releaseLock();}
}
