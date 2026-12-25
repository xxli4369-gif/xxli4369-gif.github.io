import {randomInt,randomUUID} from "node:crypto";
import assert from "node:assert/strict";
// Use a fresh synthetic account only on the isolated QA server.
export async function signInForTest(p,base){
 assert.equal(base,"http://127.0.0.1:8771");
 const response=await p.request.post(base+"/api/account/register",{headers:{origin:base},data:{phone:"199"+randomInt(10000000,99999999),password:randomUUID()}});
 assert.equal(response.status(),200);
}

