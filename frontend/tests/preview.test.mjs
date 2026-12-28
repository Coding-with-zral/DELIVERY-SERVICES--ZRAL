import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preview,createServer} from 'vite';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import localApi from '../src/preview/localApi.js';
test('actual production entrypoints, original photos and assets serve',async()=>{
  const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
  try {
    const base='http://127.0.0.1:'+server.httpServer.address().port;
    for(const route of ['/','/order','/track','/admin']){
      const res=await fetch(base+route); assert.equal(res.status,200);
      const html=await res.text(); assert.match(html,/Baraton Express/);
      const asset=html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
      const bundle=await (await fetch(base+asset)).text();
      assert.match(bundle,/Public preview/);
      assert.doesNotMatch(bundle,/firebaseapp\.com|identitytoolkit\.googleapis\.com|maps\.googleapis\.com|localhost:5000|https:\/\/wa\.me/);
    }
    for (const image of ['hero_baraton_rider','vendor_food_meal','vendor_groceries','vendor_pharmacy','vendor_stationery']){
      const result=await fetch(base+'/images/'+image+'.jpg'); assert.equal(result.status,200);assert.match(result.headers.get('content-type'),/image\/jpeg/);
    }
  } finally { await new Promise(resolve=>server.httpServer.close(resolve)); }
});
test('Vercel is static-only and denies network access',async()=>{
  const config=JSON.parse(await readFile('../vercel.json','utf8'));
  assert.equal(config.outputDirectory,'frontend/dist');
  assert.equal(config.builds,undefined);
  assert.deepEqual(config.rewrites.map(r=>r.source),['/order','/track','/admin']);
  assert.match(config.headers[0].headers[0].value,/connect-src 'none'/);
});
test('actual latest page components render original UI and demo labels',async()=>{
  const server=await createServer({optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true},appType:'custom'});
  try{
    const {AppProvider}=await server.ssrLoadModule('/src/context/AppContext.jsx');
    const {default:Layout}=await server.ssrLoadModule('/src/components/Layout.jsx');
    for (const [page,expected] of [['Home',/Fast delivery across UEAB/],['Order',/Place an order/],['Track',/Track your delivery/],['Admin',/Admin/]]){
      const {default:Component}=await server.ssrLoadModule('/src/pages/'+page+'.jsx');
      const html=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(AppProvider,null,React.createElement(Layout,null,React.createElement(Component)))));
      assert.match(html,expected);assert.match(html,/fictional data only/);
      assert.doesNotMatch(html,/href="https?:\/\//);
      if(page==='Order')assert.match(html,/id="cust-phone"[^>]*readonly/i);
    }
  }finally{await server.close()}
});
test('local order creation, tracking, assignment and payment isolation',async()=>{
  assert.equal((await localApi.get('/orders')).data.length,1);
  await localApi.post('/order',{orderCode:'BX-TEST',location:'UEAB Main Gate',itemSummary:'Sample groceries',total:200,phone:'not stored',customerName:'not stored'});
  let tracked=(await localApi.get('/order-track/BX-TEST')).data;
  assert.equal(tracked.customerName,'Sample customer');assert.equal(tracked.phone,undefined);
  await localApi.put('/order/BX-TEST',{status:'delivered'});
  assert.equal((await localApi.get('/order-track/BX-TEST')).data.status,'delivered');
  await assert.rejects(localApi.post('/mpesa',{}));
});
