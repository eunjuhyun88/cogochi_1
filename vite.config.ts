import fs from 'node:fs';
import path from 'node:path';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const workspaceRoot = process.cwd();
const nodeModulesPath = path.join(workspaceRoot, 'node_modules');
const fsAllow = [workspaceRoot];

if (fs.existsSync(nodeModulesPath)) {
	const resolvedNodeModules = fs.realpathSync(nodeModulesPath);
	if (!resolvedNodeModules.startsWith(workspaceRoot)) {
		fsAllow.push(resolvedNodeModules);
	}
}

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		host: '0.0.0.0',
		allowedHosts: ['localhost', '127.0.0.1', '.ngrok-free.app', '.ngrok.app'],
		fs: {
			allow: fsAllow
		}
	}
});
