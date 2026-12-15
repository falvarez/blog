// Minifica los CSS/JS de assets/ y los deja en source/build/ con hash en el nombre.
// Genera assets-manifest.json, que lee la función Twig asset_url().
//
//   node bin/build-assets.mjs           -> producción: nombres con hash
//   node bin/build-assets.mjs --watch   -> desarrollo: nombres estables y recompilación continua
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'assets');
const OUT = path.join(ROOT, 'source/build');
const MANIFEST = path.join(ROOT, 'assets-manifest.json');
const watch = process.argv.includes('--watch');

const list = (dir) => fs.readdirSync(path.join(SRC, dir))
    .filter((f) => /\.(css|js)$/.test(f))
    .map((f) => path.join(SRC, dir, f));

const common = {
    outbase: SRC,
    outdir: OUT,
    entryNames: watch ? '[dir]/[name]' : '[dir]/[name]-[hash]',
    metafile: true,
    logLevel: 'info',
};

const builds = {
    // Ficheros propios: se minifican
    own: { ...common, entryPoints: [...list('css'), ...list('js')], minify: true },
    // Librerías ya minificadas: solo se copian (con hash)
    vendor: { ...common, entryPoints: list('vendor'), loader: { '.css': 'copy', '.js': 'copy' } },
};

const metafiles = {};

function writeManifest() {
    const manifest = {};
    for (const meta of Object.values(metafiles)) {
        for (const [out, info] of Object.entries(meta.outputs)) {
            if (!info.entryPoint) continue;
            const key = path.relative(SRC, path.resolve(ROOT, info.entryPoint));
            manifest[key] = '/' + path.relative(path.join(ROOT, 'source'), path.resolve(ROOT, out));
        }
    }
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
}

// El manifest solo se escribe cuando todo está compilado, para que el healthcheck no se adelante
fs.rmSync(MANIFEST, { force: true });
// Limpieza de ficheros de builds anteriores (hashes antiguos)
fs.rmSync(OUT, { recursive: true, force: true });

if (watch) {
    for (const [name, options] of Object.entries(builds)) {
        const ctx = await esbuild.context({
            ...options,
            plugins: [{
                name: 'manifest',
                setup(build) {
                    build.onEnd((result) => {
                        if (!result.metafile) return;
                        metafiles[name] = result.metafile;
                        if (Object.keys(metafiles).length === Object.keys(builds).length) writeManifest();
                    });
                },
            }],
        });
        await ctx.watch();
    }
} else {
    for (const [name, options] of Object.entries(builds)) {
        metafiles[name] = (await esbuild.build(options)).metafile;
    }
    writeManifest();
}
