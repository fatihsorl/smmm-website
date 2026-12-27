/** Tahakkuktan mükellef bulma kuralları: npx jiti scripts/tahakkuk-testi.ts */
import assert from "node:assert/strict";
import { clientsInSlip, slipMail, slipProblem, DEFAULT_SLIP } from "../src/lib/office/slips";
const c=(taxNo:string,tckn="")=>({taxNo,tckn}); const L=[c("1234567890"),c("","12345678901"),c("5555555555"),c("","")];
const n=(t:string)=>clientsInSlip(t,L).map(x=>L.indexOf(x));
assert.deepEqual(n("VKN: 1234567890 TL"),[0]);assert.deepEqual(n("1 2 3 4 5 6 7 8 9 0"),[0]);assert.deepEqual(n("12345678901"),[1]);
assert.deepEqual(n("91234567890"),[]);assert.deepEqual(n("1234567890 ve 5555555555"),[0,2]);assert.deepEqual(n(""),[]);assert.deepEqual(n("123456789\n0"),[]);
assert.equal(slipProblem(DEFAULT_SLIP),"");assert.equal(slipMail({name:"A",fullName:"A Ltd"},"2026-11",DEFAULT_SLIP).subject,"Kasım 2026 tahakkuk fişleriniz");
console.log("Tahakkuk kuralları doğru.");
