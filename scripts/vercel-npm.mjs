import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// Some build environments supply the obsolete npm_config_cache_dir alias.
// Translate it before starting npm, so npm itself never reads an unknown setting.
export function npmEnvironment(source){
 const env={...source};let cacheDirectory;
 for(const key of Object.keys(env))if(key.toLowerCase()==='npm_config_cache_dir'){cacheDirectory=env[key];delete env[key];}
 if(cacheDirectory&&!Object.keys(env).some(key=>key.toLowerCase()==='npm_config_cache'))env.npm_config_cache=cacheDirectory;
 return env;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const action=process.argv[2];
 if(!['install','build'].includes(action))throw Error('Expected install or build');
 const args=action==='install'?['ci','--no-audit','--no-fund']:['run','build'];
 const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',args,{stdio:'inherit',env:npmEnvironment(process.env),shell:process.platform==='win32'});
 if(result.error){console.error(result.error.message);process.exit(1);}process.exit(result.status??1);
}
