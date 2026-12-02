<template>
    <div class='card h-100 w-100'>
        <div
            v-if='dragHandle'
            class='card-header'
        >
            <IconGripVertical
                v-if='dragHandle'
                class='drag-handle cursor-move'
                :size='24'
                :stroke='1'
            />
            <h3
                class='card-title'
                v-text='label'
            />
            <div class='btn-list ms-auto'>
                <slot name='toolbar' />
            </div>
        </div>
        <NoAccess
            v-if='iam && auth && !is_iam("Training:View")'
            :compact='true'
        />
        <div
            v-else
            class='card-body d-flex flex-column justify-content-center py-2'
        >
            <div
                v-if='!dragHandle'
                class='subheader mb-1'
                v-text='label'
            />
            <div class='d-flex align-items-baseline gap-2'>
                <span
                    class='h1 mb-0'
                    v-text='loading ? "–" : Math.round(percent * 100) + "%"'
                />
                <span
                    v-if='!loading'
                    class='text-secondary small text-truncate'
                    v-text='`${attended} of ${total} required trainings`'
                />
                <div class='ms-auto flex-shrink-0 small'>
                    <TablerDropdown>
                        <a
                            class='dropdown-toggle text-muted cursor-pointer'
                            v-text='range'
                        />
                        <template #dropdown>
                            <a
                                v-for='option in ranges'
                                :key='option'
                                class='dropdown-item cursor-pointer'
                                :class='{ active: option === range }'
                                @click='range = option'
                                v-text='option'
                            />
                        </template>
                    </TablerDropdown>
                </div>
            </div>
            <TablerProgress
                :key='percent'
                class='mt-2'
                :percent='loading ? 0 : percent'
            />
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'
import {
    TablerProgress,
    TablerDropdown
} from '@tak-ps/vue-tabler';
import {
    IconGripVertical
} from '@tabler/icons-vue';
import iamHelper from '../../iam.js';
import NoAccess from '../util/NoAccess.vue';
import moment from 'moment';

const props = defineProps({
    label: {
        type: String,
        default: 'Annual Training Rate (To Date)'
    },
    assigned: {
        type: Number,
        default: null
    },
    dragHandle: {
        type: Boolean,
        default: false
    },
    // Show the card's own toolbar actions
    actions: {
        type: Boolean,
        default: true
    },
    iam: {
        type: Object,
        default: null
    },
    auth: {
        type: Object,
        default: null
    }
})

const is_iam = (permission) => iamHelper(props.iam, props.auth, permission);

const ranges = ['Current Year', '1st Quarter', '2nd Quarter', '3rd Quarter', '4th Quarter', 'All Time'];
const range = ref('Current Year')
const loading = ref(true)
const total = ref(0)
const attended = ref(0)
const percent = ref(0)

const getQuarterRange = (quarter) => {
    const start = moment().quarter(quarter).startOf('quarter').format('YYYY-MM-DD');
    const end = moment().quarter(quarter).endOf('quarter').format('YYYY-MM-DD');
    return {start, end};
}

const fetch = async () => {
    loading.value = true;
    const url = window.stdurl('/api/training');
    url.searchParams.append('limit', 1);
    url.searchParams.append('required', 'true');

    if (range.value.includes('Quarter')) {
        const q = parseInt(range.value[0]);
        const { start, end } = getQuarterRange(q);
        url.searchParams.append('start', start);
        url.searchParams.append('end', end);
    } else if (range.value !== 'All Time') {
        url.searchParams.append('start', moment().format('YYYY') + '-01-01');
        url.searchParams.append('end', moment().format('YYYY-MM-DD'));
    }

    total.value = (await window.std(url)).total;

    url.searchParams.delete('required');
    url.searchParams.append('assigned', props.assigned);

    attended.value = (await window.std(url)).total;

    if (total.value === 0) percent.value = 1;
    else percent.value = attended.value / total.value;

    loading.value = false;
}

watch(range, async () => {
    await fetch();
})

onMounted(async () => {
    await fetch();
})
</script>
