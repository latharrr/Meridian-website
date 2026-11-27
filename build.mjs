import * as esbuild from 'esbuild';
import fs from 'fs';
const r = await esbuild.build({ entryPoints:['src/main.js'], bundle:true, minify:true, format:'iife', target:'es2020', write:false, legalComments:'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html = fs.readFileSync('index.template.html','utf8').replace('{{APP}}', ()=>js);
fs.mkdirSync('dist',{recursive:true}); fs.writeFileSync('dist/index.html', html);
console.log('built', (html.length/1024).toFixed(0)+' KB');
