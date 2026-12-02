import test from 'node:test';
import assert from 'node:assert/strict';
import {npmEnvironment} from '../scripts/vercel-npm.mjs';
test('obsolete cache-directory env is converted without dropping cache or unrelated credentials',()=>{
 const input={NPM_CONFIG_CACHE_DIR:'/tmp/npm-cache',TOKEN:'test-placeholder'};
 assert.deepEqual(npmEnvironment(input),{npm_config_cache:'/tmp/npm-cache',TOKEN:'test-placeholder'});
 assert.equal(input.NPM_CONFIG_CACHE_DIR,'/tmp/npm-cache');
 assert.deepEqual(npmEnvironment({npm_config_cache_dir:'/old',NPM_CONFIG_CACHE:'/current'}),{NPM_CONFIG_CACHE:'/current'});
 assert.deepEqual(npmEnvironment({npm_config_cache_dir:''}),{});
});
