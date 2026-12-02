import fs from 'fs';
import path from 'path';
import cors from 'cors';
import history from 'connect-history-api-fallback';
import express from 'express';
import Schema from '@openaddresses/batch-schema';
import minimist from 'minimist';

try {
    const dotfile = new URL('.env', import.meta.url);

    fs.accessSync(dotfile);

    Object.assign(process.env, JSON.parse(String(fs.readFileSync(dotfile))));
} catch (err) {
    console.log(`ok - no .env file loaded: ${err}`);
}

import Config from './lib/config.js';
import Heartbeat from './lib/heartbeat.js';

const pkg = JSON.parse(String(fs.readFileSync(new URL('./package.json', import.meta.url))));

const args = minimist(process.argv, {
    boolean: ['help', 'silent', 'heartbeat', 'email'],
    string: ['postgres']
});

process.on('unhandledRejection', (reason, p) => {
    console.log('Unhandled Rejection at: Promise', p, 'reason:', reason);
    // application specific logging, throwing an error, or other logic here
});

if (import.meta.url === `file://${process.argv[1]}`) {
    await server();
}

/**
 * @apiDefine user User
 *   A user must be logged in to use this endpoint
 */
/**
 * @apiDefine public Public
 *   This API endpoint does not require authentication
 */

export default async function server() {
    const config = await Config.env(args as any);
    if (config.heartbeat) new Heartbeat(config);

    const app = express();

    const schema = new Schema(express.Router(), {
        logging: true,
        limit: 50,
        openapi: {
            info: {
                title: 'SAR Management API',
                version: pkg.version,
            },
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                        description: 'SAR Management User JWT',
                    },
                },
            },
            security: [{
                bearerAuth: [],
            }],
        },
    });

    app.disable('x-powered-by');
    app.use(cors({
        origin: true,
        allowedHeaders: ['Content-Type', 'Content-Length', 'Authorization', 'x-requested-with'],
        credentials: true
    }));

    /**
     * @api {get} /api Get Metadata
     * @apiVersion 1.0.0
     * @apiName Server
     * @apiGroup Server
     * @apiPermission public
     *
     * @apiDescription
     *     Return basic metadata about server configuration
     *
     * @apiSchema {jsonschema=./schema/res.Server.json} apiSuccess
     */
    app.get('/api', (req, res) => {
        res.json({
            version: pkg.version
        });
    });

    app.use('/api', schema.router);

    await schema.api();

    await schema.load(
        new URL('./routes/', import.meta.url),
        config,
        {
            silent: !!config.silent
        }
    );

    app.use(history({
        rewrites: [{
            // API Docs are a separate Vite entry (web/docs.html) rendered by Scalar
            // from the OpenAPI document served at /api/openapi
            from: /^\/docs(\/.*)?$/,
            to: '/docs.html'
        },{
            from: /.*\/js\/.*$/,
            to: function(context) {
                return context.parsedUrl.pathname!.replace(/.*\/js\//, '/js/');
            }
        },{
            from: /.*$/,
            to: function(context) {
                const parse = path.parse(context.parsedUrl.pathname!);
                if (parse.ext) {
                    return context.parsedUrl.pathname!;
                } else {
                    return '/';
                }
            }
        }]
    }));

    app.use(express.static('web/dist', {
        // The service worker resolves the deployed build from /.vite/manifest.json
        dotfiles: 'allow'
    }));

    return new Promise((resolve) => {
        const srv = app.listen(4999, () => {
            if (!config.silent) console.log('ok - http://localhost:4999');
            resolve(srv);
        });
    });
}
