const $=id=>document.getElementById(id);
const labels={orders:"Orders",email_events:"Email events",ad_spend:"Ad spend"};
const number=value=>value==null?"—":Number(value).toLocaleString("en-US");
const currency=(value,code)=>Number(value).toLocaleString("en-US",{style:"currency",currency:code});
let data, sequence=0;
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
async function get(url){const r=await fetch(url,{cache:"no-store"});const value=await r.json();if(!r.ok)throw Error(value.error||"Request failed");return value;}
function tableRow(values){const tr=el("tr");for(const v of values)tr.append(v instanceof Node?v:el("td",v));return tr;}
function renderBatches(){
 const rows=data.batches.filter(b=>(!$("source").value||b.source===$("source").value)&&(!$("status").value||b.status===$("status").value));
 $("batches").replaceChildren(...rows.map(b=>tableRow([labels[b.source]||b.source,number(b.batch_number),b.covers_from+" — "+b.covers_to,el("td",b.status,b.status),number(b.attempt_count),number(b.rows_seen),number(b.rows_inserted),number(b.rows_skipped)])));
 if(!rows.length){const cell=el("td","No batches match.");cell.colSpan=8;$("batches").append(tableRow([cell]));}
}
function renderReport(){
 const key=$("report").value;
 const columns=key==="orders"?["Date","Currency","Orders","Gross revenue"]:key==="email"?["Date","Event type","Events"]:["Date","Platform","Spend (USD)"];
 $("report-head").replaceChildren();const h=el("tr");h.append(...columns.map(v=>el("th",v)));$("report-head").append(h);
 $("report-rows").replaceChildren(...data[key].map(r=>tableRow(key==="orders"?[r.date,r.currency,number(r.orders),currency(r.gross_revenue,r.currency)]:key==="email"?[r.date,r.event_type,number(r.events)]:[r.date,r.platform,currency(r.spend_usd,"USD")])));
}
function render(){
 const total=data.batches.length,c=data.counts;
 $("metrics").replaceChildren(...[["Expected batches",total],["Completed",c.completed],["Missing",c.missing],["Failed / running",c.failed+c.running],["Raw records",data.records.reduce((s,r)=>s+Number(r.count),0)]].map(([label,value])=>{const n=el("div",undefined,"metric");n.append(el("span",label),el("strong",number(value)));return n;}));
 $("coverage").textContent=c.completed+" of "+total+" completed";
 $("sources").replaceChildren(...Object.keys(labels).map(source=>{const rows=data.batches.filter(b=>b.source===source),box=el("div"),label=el("div",undefined,"source-label"),track=el("div",undefined,"track");label.append(el("span",labels[source]),el("strong",rows.filter(b=>b.status==="completed").length+" / "+rows.length));for(const status of ["completed","missing","failed","running","pending"]){const count=rows.filter(b=>b.status===status).length;if(count){const bar=el("i",undefined,status);bar.style.width=count/rows.length*100+"%";bar.title=status+": "+count;track.append(bar);}}box.append(label,track);return box;}));
 $("records").replaceChildren(...Object.keys(labels).map(source=>{const row=el("div",undefined,"source-label");row.append(el("span",labels[source]),el("strong",number(data.records.find(r=>r.source===source)?.count??0)));return row;}));
 renderBatches();renderReport();
}
async function load(){
 const id=++sequence,tenant=$("tenant").value;
 if(!tenant)return;
 $("refresh").disabled=true;$("message").textContent="Loading…";$("dashboard").hidden=true;
 try{const result=await get("/api/dashboard?tenant="+encodeURIComponent(tenant));if(id!==sequence)return;data=result;render();$("updated").textContent="Last refreshed "+new Date(data.observedAt).toLocaleTimeString();$("dashboard").hidden=false;$("message").textContent="";}
 catch(e){if(id===sequence)$("message").textContent=e.message;}finally{if(id===sequence)$("refresh").disabled=false;}
}
async function init(){try{const tenants=await get("/api/tenants");$("tenant").replaceChildren(...tenants.map(t=>{const o=el("option",t.display_name);o.value=t.id;return o;}));if(!tenants.length){$("message").textContent="No tenants configured. Run npm run sync.";return;}await load();}catch(e){$("message").textContent=e.message;}}
$("tenant").onchange=load;$("refresh").onclick=()=>{$("tenant").options.length?load():init();};$("source").onchange=renderBatches;$("status").onchange=renderBatches;$("report").onchange=renderReport;init();
