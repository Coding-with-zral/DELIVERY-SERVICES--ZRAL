// In-memory fictional workflows only. No network, account, payments, or browser storage.
const orders = [{_id:'BX-DEMO',orderCode:'BX-DEMO',customerName:'Sample customer',location:'UEAB Main Gate',itemSummary:'Sample lunch',status:'picked',paymentStatus:'unpaid',total:250,tier:'standard',riderName:'Sample rider',createdAt:new Date().toISOString()}];
const riders = [{_id:'DEMO-1',displayName:'Sample rider',vehiclePlate:'DEMO-001',zone:'UEAB Main Gate',status:'available',activeOrderCount:1}];
let location={lat:0.2587,lng:35.0835,riderName:'Sample rider',zone:'UEAB Main Gate'};
const ok=data=>Promise.resolve({data:structuredClone(data)});
const fail=()=>Promise.reject({response:{data:{error:'Unavailable in public sample preview'}}});
function get(path){
 if(path==='/orders')return ok(orders);
 if(path==='/riders')return ok(riders);
 if(path==='/rider-location')return ok(location);
 if(path==='/stats')return ok({total:orders.length,active:orders.filter(o=>o.status!=='delivered').length});
 if(path.startsWith('/order-track/')){
  const o=orders.find(o=>o.orderCode===decodeURIComponent(path.split('/').pop()));
  return o?ok({...o,lat:location.lat,lng:location.lng,destinationArea:o.location,etaMinutes:25}):fail();
 }
 return fail();
}
function post(path,data){
 if(path==='/order'){
  const {_id,orderCode,location,itemSummary,tier,total,subtotal,deliveryFee,paymentMethod}=data;
  orders.push({_id:orderCode,orderCode,location,itemSummary,tier,total,subtotal,deliveryFee,paymentMethod,paymentStatus:'unpaid',status:'pending',customerName:'Sample customer',createdAt:new Date().toISOString()});
  return ok({orderCode});
 }
 if(path==='/riders'){
  riders.push({_id:'DEMO-'+(riders.length+1),displayName:'Sample rider',vehiclePlate:'DEMO-001',zone:'Baraton Centre',status:'available',activeOrderCount:0});return ok({});
 }
 if(path==='/rider-location'){location={...location,lat:data.lat,lng:data.lng,zone:data.zone};return ok(location)}
 return fail();
}
function put(path,patch){
 const id=decodeURIComponent(path.split('/').pop());
 const found=(path.startsWith('/order/')?orders:path.startsWith('/riders/')?riders:[]).find(o=>o._id===id||o.orderCode===id);
 if(!found)return fail();
 for(const k of ['status','paymentStatus','riderId','riderName'])if(k in patch)found[k]=patch[k];
 return ok(found);
}
export default {get,post,put};
