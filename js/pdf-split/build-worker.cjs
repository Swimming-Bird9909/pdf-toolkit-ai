// 合并本地依赖，首选文件时不再串行等待两个库。更新任一源文件后重新运行本脚本。
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const parts=[read('../pdf-merge/pdf-lib-1.17.1.min.js'),read('jszip-3.10.1.min.js'),read('worker-v1.js').replace(/^importScripts.*\n/,'')];
fs.writeFileSync(path.join(__dirname,'engine-4.js'),parts.join('\n;\n'));
