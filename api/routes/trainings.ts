import Err from '@openaddresses/batch-error';
import { GenericListOrder, Param } from '@openaddresses/batch-generic';
import { sql, eq } from 'drizzle-orm';
import { Type } from '@sinclair/typebox';
import Auth, { PermissionsLevel, IamGroup } from '../lib/auth.js';
import { Training, UserIncident, EquipmentIncident } from '../lib/schema.js';
import Schema from '@openaddresses/batch-schema';
import Config from '../lib/config.js';
import { StandardResponse, TrainingResponse } from '../lib/types.js';

export default async function router(schema: Schema, config: Config) {
    await schema.get('/training', {
        name: 'List Trainings',
        group: 'Training',
        description: 'Get all trainings for the Org',
        query: Type.Object({
            limit: Type.Optional(Type.Integer()),
            page: Type.Optional(Type.Integer()),
            order: Type.Optional(Type.Enum(GenericListOrder)),
            start: Type.Optional(Type.String()),
            end: Type.Optional(Type.String()),
            assigned: Type.Optional(Type.Integer()),
            required: Type.Optional(Type.Boolean()),
            team: Type.Optional(Type.Integer()),
            tag: Type.Optional(Type.String({ description: 'Comma separated Tag IDs - only trainings with any of these tags' })),
            sort: Type.Optional(Type.String({default: 'created', enum: Object.keys(Training)})),
            filter: Type.Optional(Type.String({ default: '' }))
        }),
        res: Type.Object({
            total: Type.Integer(),
            items: Type.Array(TrainingResponse)
        })
    }, async (req, res) => {
        try {
            await Auth.is_iam(config, req, IamGroup.Training, PermissionsLevel.VIEW);

            const tags = (req.query.tag || '').split(',').filter((id) => id.trim().length).map((id) => {
                if (!/^\d+$/.test(id.trim())) throw new Err(400, null, 'tag must be a comma separated list of integer IDs');
                return parseInt(id.trim(), 10);
            });

            const list = await config.models.Training.augmented_list({
                limit: req.query.limit,
                page: req.query.page,
                order: req.query.order,
                sort: req.query.sort,
                where: sql`
                    (${req.query.filter}::TEXT IS NULL OR title ~* ${req.query.filter})
                    AND (${Param(req.query.assigned)}::INT IS NULL OR users @> ARRAY[${Param(req.query.assigned)}::INT])
                    AND (${Param(req.query.team)}::INT IS NULL OR teams_id @> ARRAY[${Param(req.query.team)}::INT])
                    ${tags.length ? sql`AND tags_id && ARRAY[${sql.join(tags.map((id) => sql`${Param(id)}::INT`), sql`, `)}]` : sql``}
                    AND (${Param(req.query.required)}::BOOLEAN IS NULL OR required = ${Param(req.query.required)})
                    AND (${Param(req.query.start)}::TIMESTAMP IS NULL OR start_ts >= ${Param(req.query.start)}::TIMESTAMP)
                    AND (${Param(req.query.end)}::TIMESTAMP IS NULL OR end_ts < ${Param(req.query.end)}::TIMESTAMP + INTERVAL '1 day')
                `
            })

            res.json(list);
        } catch (err) {
             Err.respond(err, res);
        }
    });

    await schema.get('/training/:trainingid', {
        name: 'Get Training',
        group: 'Training',
        description: 'Get a single Training',
        params: Type.Object({
            trainingid: Type.Integer(),
        }),
        res: TrainingResponse
    }, async (req, res) => {
        try {
            await Auth.is_iam(config, req, IamGroup.Training, PermissionsLevel.VIEW);

            const training = await config.models.Training.augmented_from(req.params.trainingid);
            if (!training.users) training.users = [];
            res.json(training);
        } catch (err) {
             Err.respond(err, res);
        }
    });

    await schema.post('/training', {
        name: 'Create Training',
        group: 'Training',
        description: 'Create a new training',
        body: Type.Object({
            title: Type.String(),
            body: Type.String(),
            start_ts: Type.String(),
            end_ts: Type.String(),
            location: Type.String(),
            location_geom: Type.Optional(Type.Any()),
            required: Type.Boolean({ default: false }),
            assigned: Type.Optional(Type.Array(Type.Object({
                role: Type.String(),
                confirmed: Type.Boolean(),
                uid: Type.Integer()
            }))),
            teams: Type.Optional(Type.Array(Type.Integer())),
            tags: Type.Optional(Type.Array(Type.Integer())),
            assets: Type.Optional(Type.Array(Type.Integer())),
            agencies: Type.Optional(Type.Array(Type.Integer()))
        }),
        res: TrainingResponse
    }, async (req, res) => {
        try {
            const user = await Auth.is_iam(config, req, IamGroup.Training, PermissionsLevel.MANAGE);

            if (new Date(req.body.start_ts) >= new Date(req.body.end_ts)) {
                throw new Err(400, null, 'Start Date must be before End Date');
            }

            const assigned = req.body.assigned;
            delete req.body.assigned;
            const teams = req.body.teams;
            delete req.body.teams;
            const tags = req.body.tags;
            delete req.body.tags;
            const assets = req.body.assets;
            delete req.body.assets;
            const agencies = req.body.agencies;
            delete req.body.agencies;

            // Validate that at least one agency belongs to the user
            if (agencies && agencies.length > 0) {
                const userAgencies = await config.models.UserAgency.listByUser(user.id);
                const userAgencyIds = userAgencies.items.map(ua => ua.agency_id);
                const hasOwnAgency = agencies.some(agencyId => userAgencyIds.includes(agencyId));
                
                if (!hasOwnAgency) {
                    throw new Err(400, null, 'At least one agency must belong to you');
                }
            } else {
                throw new Err(400, null, 'At least one agency is required');
            }

            const training = await config.models.Training.generate({
                ...req.body,
                author: user.id
            });

            if (assigned) {
                for (const a of assigned) {
                    await config.models.TrainingAssigned.generate({
                        training_id: training.id,
                        role: a.role,
                        confirmed: a.confirmed,
                        uid: a.uid
                    });
                }
            }

            if (teams) {
                for (const a of teams) {
                    await config.models.TrainingTeam.generate({
                        training_id: training.id,
                        team_id: a
                    });
                }
            }

            if (tags) {
                for (const a of tags) {
                    await config.models.TrainingTagAssigned.generate({
                        training_id: training.id,
                        tag_id: a
                    });
                }
            }


            if (assets) {
                for (const a of assets) {
                    await config.models.TrainingAsset.generate({
                        training_id: training.id,
                        asset_id: a
                    });
                }
            }

            if (agencies) {
                for (const a of agencies) {
                    await config.models.TrainingAgency.generate({
                        training_id: training.id,
                        agency_id: a
                    });
                }
            }

            res.json(await config.models.Training.augmented_from(training.id));
        } catch (err) {
             Err.respond(err, res);
        }
    });

    await schema.patch('/training/:trainingid', {
        name: 'Update Training',
        group: 'Training',
        description: 'Update an existing training',
        params: Type.Object({
            trainingid: Type.Integer(),
        }),
        body: Type.Object({
            title: Type.Optional(Type.String()),
            body: Type.Optional(Type.String()),
            required: Type.Optional(Type.Boolean()),
            start_ts: Type.Optional(Type.String()),
            end_ts: Type.Optional(Type.String()),
            location: Type.Optional(Type.String()),
            location_geom: Type.Optional(Type.Any()),
            teams: Type.Optional(Type.Array(Type.Integer())),
            tags: Type.Optional(Type.Array(Type.Integer())),
            assets: Type.Optional(Type.Array(Type.Integer())),
            agencies: Type.Optional(Type.Array(Type.Integer()))
        }),
        res: TrainingResponse
    }, async (req, res) => {
        try {
            const user = await Auth.is_iam(config, req, IamGroup.Training, PermissionsLevel.MANAGE);

            if (req.body.start_ts || req.body.end_ts) {
                const training = await config.models.Training.from(req.params.trainingid);
                const start = req.body.start_ts ? new Date(req.body.start_ts) : new Date(training.start_ts);
                const end = req.body.end_ts ? new Date(req.body.end_ts) : new Date(training.end_ts);

                if (start >= end) throw new Err(400, null, 'Start Date must be before End Date');
            }

            const teams = req.body.teams;
            delete req.body.teams;
            const tags = req.body.tags;
            delete req.body.tags;
            const assets = req.body.assets;
            delete req.body.assets;
            const agencies = req.body.agencies;
            delete req.body.agencies;

            // Validate agencies if provided in PATCH request
            if (agencies !== undefined) {
                if (!agencies || agencies.length === 0) {
                    throw new Err(400, null, 'At least one agency is required');
                }
                
                const userAgencies = await config.models.UserAgency.listByUser(user.id);
                const userAgencyIds = userAgencies.items.map(ua => ua.agency_id);
                const hasOwnAgency = agencies.some(agencyId => userAgencyIds.includes(agencyId));
                
                if (!hasOwnAgency) {
                    throw new Err(400, null, 'At least one agency must belong to you');
                }
            }

            await config.models.Training.commit(req.params.trainingid, req.body);

            if (teams) {
                await config.models.TrainingTeam.delete(sql`training_id = ${req.params.trainingid}`)

                for (const a of teams) {
                    await config.models.TrainingTeam.generate({
                        training_id: req.params.trainingid,
                        team_id: a
                    });
                }
            }

            if (tags) {
                await config.models.TrainingTagAssigned.delete(sql`training_id = ${req.params.trainingid}`)

                for (const a of tags) {
                    await config.models.TrainingTagAssigned.generate({
                        training_id: req.params.trainingid,
                        tag_id: a
                    });
                }
            }


            if (assets) {
                await config.models.TrainingAsset.delete(sql`training_id = ${req.params.trainingid}`)

                for (const a of assets) {
                    await config.models.TrainingAsset.generate({
                        training_id: req.params.trainingid,
                        asset_id: a
                    });
                }
            }

            if (agencies) {
                await config.models.TrainingAgency.delete(sql`training_id = ${req.params.trainingid}`)

                for (const a of agencies) {
                    await config.models.TrainingAgency.generate({
                        training_id: req.params.trainingid,
                        agency_id: a
                    });
                }
            }

            res.json(await config.models.Training.augmented_from(req.params.trainingid));
        } catch (err) {
             Err.respond(err, res);
        }
    });

    await schema.delete('/training/:trainingid', {
        name: 'Delete Training',
        group: 'Training',
        description: 'Remove an existing training',
        params: Type.Object({
            trainingid: Type.Integer(),
        }),
        res: StandardResponse
    }, async (req, res) => {
        try {
            await Auth.is_iam(config, req, IamGroup.Training, PermissionsLevel.ADMIN);

            await config.models.TrainingTeam.delete(sql`
                training_id = ${req.params.trainingid}
            `);

            await config.models.TrainingAssigned.delete(sql`
                training_id = ${req.params.trainingid}
            `);

            await config.models.TrainingAsset.delete(sql`
                training_id = ${req.params.trainingid}
            `);

            await config.models.TrainingTagAssigned.delete(sql`
                training_id = ${req.params.trainingid}
            `);

            await config.models.TrainingAgency.delete(sql`
                training_id = ${req.params.trainingid}
            `);

            await config.pool.update(UserIncident)
                .set({ training_id: null })
                .where(eq(UserIncident.training_id, req.params.trainingid));

            await config.pool.update(EquipmentIncident)
                .set({ training_id: null })
                .where(eq(EquipmentIncident.training_id, req.params.trainingid));

            await config.models.Training.delete(req.params.trainingid);

            res.json({
                status: 200,
                message: 'Training Deleted'
            });
        } catch (err) {
             Err.respond(err, res);
        }
    });
}
