import { mkdirSync, mkdtempSync } from "node:fs";
import { createServer, request } from "node:http";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import next from "next";
import { test as base, type Route } from "@playwright/test";
import { closeDatabase, database } from "../../src/lib/db";
import { hashPassword } from "../../src/lib/identity";

async function throughPipe(route:Route,socketPath:string) {
  const incoming=route.request();
  const url=new URL(incoming.url());
  const headers={...await incoming.allHeaders(),host:url.host};
  const body=incoming.postDataBuffer();
  if(body) Object.assign(headers,{"content-length":String(body.length)});
  delete (headers as Record<string,string>)["accept-encoding"];
  const dispatch=()=>new Promise<{status:number;headers:Record<string,string>;body:Buffer}>((resolve,reject)=>{
    const upstream=request({socketPath,path:url.pathname+url.search,method:incoming.method(),headers,agent:false},response=>{
      const parts:Buffer[]=[];
      response.on("data",chunk=>parts.push(chunk as Buffer));
      response.on("error",reject);
      response.on("end",()=>{
        const out:Record<string,string>={};
        for(const [key,value] of Object.entries(response.headers)) {
          if(value!==undefined&&!["connection","keep-alive","transfer-encoding"].includes(key)) out[key]=Array.isArray(value)?value.join("\n"):value;
        }
        resolve({status:response.statusCode??500,headers:out,body:Buffer.concat(parts)});
      });
    });
    upstream.on("error",reject);
    upstream.end(body??undefined);
  });
  const result=await dispatch().catch(async(error:NodeJS.ErrnoException)=>{
    if(error.code!=="ENOENT") throw error;
    await wait(50);
    return dispatch();
  });
  if(incoming.isNavigationRequest()&&result.status>=300&&result.status<400&&result.headers.location) {
    const location=JSON.stringify(new URL(result.headers.location,url).href).replaceAll("<","\\u003c");
    // Browser routing intercepts the first request in a redirect chain. Start a new navigation in pipe mode.
    await route.fulfill({status:200,contentType:"text/html",body:"<!doctype html><script>location.replace("+location+")</script>"});
    return;
  }
  await route.fulfill(result);
}

export const test=base.extend<object,{pipe:string|null}>({
  pipe:[async({browserName},use)=>{
    if(process.env.MEDFOLIO_BROWSER_PIPE!=="true"){
      await use(null);
      return;
    }
    if(process.platform!=="win32") throw new Error("MEDFOLIO_BROWSER_PIPE uses a Windows named pipe.");
    delete process.env.DATABASE_URL;
    delete process.env.MEDFOLIO_REQUIRE_DATABASE;
    process.env.COOKIE_SECURE="false";
    mkdirSync(resolve(".medfolio"),{recursive:true});
    process.env.MEDFOLIO_LOCAL_DATA=mkdtempSync(resolve(".medfolio","browser-"));
    const db=await database();
    const password=process.env.MEDFOLIO_BROWSER_PASSWORD;
    if(!password) throw new Error("Missing synthetic browser test credential.");
    await db.query("INSERT INTO users(email,password_hash,role) VALUES ('qa@example.test',$1,'super_admin')",[await hashPassword(password)]);
    await closeDatabase();
    const app=next({dev:false,hostname:"medfolio.test"});
    await app.prepare();
    const server=createServer(app.getRequestHandler());
    const pipe="\\\\.\\pipe\\medfolio-browser-"+browserName+"-"+process.pid;
    await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(pipe,resolve);});
    try{await use(pipe);}
    finally{
      await new Promise<void>(resolve=>server.close(()=>resolve()));
      await app.close();
      await closeDatabase();
    }
  },{scope:"worker"}],
  context:async({context,pipe},use)=>{
    if(pipe) {
      let pending=Promise.resolve();
      await context.route("http://medfolio.test/**",route=>{
        pending=pending.then(()=>throughPipe(route,pipe)).catch(async(error:unknown)=>{
          console.error(error);
          await route.abort().catch(()=>undefined);
        });
        return pending;
      });
    }
    await use(context);
  },
});
export { expect } from "@playwright/test";
