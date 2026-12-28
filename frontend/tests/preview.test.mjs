import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preview,createServer} from 'vite';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';

test('production frontend routes and assets serve over HTTP',async()=>{
  const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
  try {
    const base='http://127.0.0.1:'+server.httpServer.address().port;
    for(const route of ['/','/order','/track','/admin']){
      const res=await fetch(base+route);
      assert.equal(res.status,200);
      const html=await res.text();
      assert.match(html,/Baraton Express/);
      const asset=html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
      const bundle=await (await fetch(base+asset)).text();
      assert.match(bundle,/No order was sent/);
      assert.doesNotMatch(bundle,/localhost:5000|maps\.googleapis\.com|REACT_APP_GOOGLE_MAPS_API_KEY/);
    }
  } finally { await new Promise(resolve=>server.httpServer.close(resolve)); }
});
test('Vercel is static-only and denies network access in frontend',async()=>{
  const config=JSON.parse(await readFile('../vercel.json','utf8'));
  assert.equal(config.outputDirectory,'frontend/dist');
  assert.equal(config.builds,undefined);
  assert.deepEqual(config.rewrites.map(r=>r.source),['/order','/track','/admin']);
  assert.match(config.headers[0].headers[0].value,/connect-src 'none'/);
});
test('actual page components render safe sample-only content', async()=>{
  const server=await createServer({optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true},appType:'custom'});
  try {
    const routeChecks=[['Home',/Try an order/],['Order',/M-Pesa \(disabled\)/],['Track',/No actual GPS/],['Admin',/Fictional orders only/]];
    for(const [page,expected] of routeChecks){
      const {default:Component}=await server.ssrLoadModule('/src/pages/'+page+'.jsx');
      const html=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(Component)));
      assert.match(html,expected);
      assert.doesNotMatch(html,/type="tel"|type="password"|placeholder="Phone"/);
    }
  } finally {await server.close()}
});
