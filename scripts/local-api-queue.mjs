// A single SQLite connection must not expose a writer's uncommitted transaction to a reader.
export function localRequestQueue() {
  let writer=Promise.resolve();
  const readers=new Set();
  return function schedule(method,work) {
    if(method==='GET'||method==='HEAD') {
      const read=writer.then(work);
      readers.add(read);
      read.then(()=>readers.delete(read),()=>readers.delete(read));
      return read;
    }
    const write=Promise.allSettled([writer,...readers]).then(work);
    writer=write.catch(()=>{});
    return write;
  };
}
