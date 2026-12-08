<template>
    <div>
        <div class='page-wrapper'>
            <div class='page-header d-print-none'>
                <div class='container-xl'>
                    <div class='row g-2 align-items-center'>
                        <div class='col d-flex'>
                            <TablerBreadCrumb />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class='page-body'>
            <div class='container-xl'>
                <div class='row row-deck row-cards'>
                    <template v-if='!is_iam("Mission:View")'>
                        <div class='col-lg-12'>
                            <NoAccess title='Missions' />
                        </div>
                    </template>
                    <template v-else>
                        <div
                            v-if='!loading.initial'
                            class='col-lg-12'
                        >
                            <HeatMap :missions='list' />
                        </div>
                        <div class='col-lg-12'>
                            <CardMissions
                                :key='cardKey'
                                label='Missions'
                                :search='true'
                                :auth='auth'
                                :iam='iam'
                                :limit='20'
                                :initial='initial'
                                @query='onQuery'
                            />
                        </div>
                    </template>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, reactive, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import iamHelper from '../iam.js';
import NoAccess from './util/NoAccess.vue';
import CardMissions from './cards/Missions.vue';
import HeatMap from './Mission/HeatMap.vue';
import { fromQuery, toQuery, applyFilters } from '../base/mission-filters.js';

import {
    TablerBreadCrumb,
} from '@tak-ps/vue-tabler';

const route = useRoute();
const router = useRouter();

const props = defineProps({
    iam: {
        type: Object,
        required: true
    },
    auth: {
        type: Object,
        required: true
    }
})

const loading = reactive({
    initial: true,
    list: true
})

// Filters restored from the URL so filtered views are shareable links
const initial = ref(fromQuery(route.query));
const cardKey = ref(0);
let current = JSON.stringify(toQuery(initial.value));

const list = reactive({
    total: 0,
    items: []
})

function is_iam(permission) {
    return iamHelper(props.iam, props.auth, permission)
}

/**
 * The heat map shows every mission matching the current filters (not just
 * the current page of the list) so the map and list always agree
 */
async function listMissions(filters) {
    loading.list = true;
    const url = window.stdurl('/api/mission');
    applyFilters(url, filters, props.auth);
    url.searchParams.set('limit', '500');
    url.searchParams.set('page', '0');
    const result = await window.std(url)
    list.total = result.total;
    list.items = result.items;
    loading.list = false;
    loading.initial = false;
}

async function onQuery(query) {
    current = JSON.stringify(query);
    await router.replace({ query });
    await listMissions(fromQuery(query));
}

// Navigation to this page from within it (ie: clicking a Tag) or via
// back/forward changes the query without the filter panel knowing
watch(() => route.query, async (query) => {
    if (route.name !== 'missions') return;

    const next = fromQuery(query);
    const serialised = JSON.stringify(toQuery(next));
    if (serialised === current) return;

    current = serialised;
    initial.value = next;
    cardKey.value++;
    await listMissions(next);
});

onMounted(async () => {
    if (is_iam('Mission:View')) await listMissions(initial.value);
})
</script>
