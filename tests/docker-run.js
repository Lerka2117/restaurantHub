/* A loopback origin is considered trustworthy by both engines, including for SW and Web Crypto. */
const net=require('node:net');
const {spawn}=require('node:child_process');
const target=new URL(process.env.UPSTREAM || 'http://app:8080');
const proxy=net.createServer(client=>{
  const upstream=net.connect(Number(target.port || 80),target.hostname);
  client.on('error',()=>upstream.destroy());
  upstream.on('error',()=>client.destroy());
  client.pipe(upstream).pipe(client);
});
proxy.listen(8089,'127.0.0.1',()=>{
  const runner=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test',...process.argv.slice(2)],{
    stdio:'inherit',env:{...process.env,BASE_URL:'http://127.0.0.1:8089'},
  });
  runner.on('exit',code=>{proxy.close();process.exitCode=code ?? 1;});
});
