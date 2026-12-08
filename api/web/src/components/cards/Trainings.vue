<template>
    <div class='card'>
        <div class='card-header'>
            <IconGripVertical
                v-if='dragHandle'
                class='drag-handle cursor-move'
                size='24'
                stroke='1'
            />
            <h3 class='card-title'>
                <a
                    class='cursor-pointer'
                    @click='goto'
                    v-text='label'
                />
            </h3>

            <div class='btn-list ms-auto'>
                <TablerIconButton
                    v-if='actions && create && is_iam("Training:Manage")'
                    title='Create Training'
                    @click='$router.push(`/training/new`)'
                >
                    <IconPlus
                        size='32'
                        stroke='1'
                    />
                </TablerIconButton>
                <TablerRefreshButton
                    v-if='actions && is_iam("Training:View")'
                    @click='fetch'
                />
                <slot name='toolbar' />
            </div>
        </div>

        <div
            v-if='search'
            class='row g-2'
        >
            <div
                class='col-auto'
                style='width: calc(100% - 48px)'
            >
                <TablerInput
                    v-model='paging.filter'
                    icon='search'
                    placeholder='Search…'
                />
            </div>
            <div class='col-auto'>
                <TablerDropdown>
                    <TablerIconButton
                        title='Search Filters'
                    >
                        <IconFilter
                            :size='32'
                            stroke='1'
                        />
                    </TablerIconButton>
                    <template #dropdown>
                        <div
                            class='p-3 row g-2'
                            style='min-width: 500px;'
                            @click.stop=''
                        >
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='paging.start'
                                    type='date'
                                    label='Start Date'
                                />
                            </div>
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='paging.end'
                                    type='date'
                                    label='End Date'
                                />
                            </div>
                            <div
                                v-if='tags.length'
                                class='col-12'
                            >
                                <label class='form-label'>
                                    Tags
                                    <span class='form-label-description'>any selected</span>
                                </label>
                                <div class='d-flex flex-wrap gap-1'>
                                    <span
                                        v-for='tag in tags'
                                        :key='tag.id'
                                        class='cursor-pointer filter-chip'
                                        :class='{ "filter-chip--off": !tagIds.includes(tag.id) }'
                                        role='button'
                                        @click='toggleTag(tag.id)'
                                    >
                                        <TagBadge :tag='tag' />
                                    </span>
                                </div>
                            </div>
                        </div>
                    </template>
                </TablerDropdown>
            </div>
            <div
                v-if='tagIds.length'
                class='col-12 d-flex flex-wrap align-items-center gap-2 px-3'
            >
                <span class='text-muted small'>Tagged:</span>
                <span
                    v-for='id in tagIds'
                    :key='id'
                    class='cursor-pointer d-inline-flex align-items-center'
                    role='button'
                    title='Remove Tag Filter'
                    @click='toggleTag(id)'
                >
                    <TagBadge :tag='tagFor(id)' />
                    <IconX
                        :size='14'
                        stroke='1.5'
                        class='ms-1'
                    />
                </span>
            </div>
        </div>

        <NoAccess
            v-if='!is_iam("Training:View")'
        />
        <TablerLoading
            v-else-if='loading'
            desc='Loading Trainings'
        />
        <TablerNone
            v-else-if='!list.items.length'
            :create='false'
            label='No Trainings'
        />
        <template v-else>
            <div class='d-flex flex-column gap-3 p-3'>
                <StandardItemTraining
                    v-for='training in list.items'
                    :key='training.id'
                    :training='training'
                    :auth='auth'
                    :attendance='attendance'
                />
            </div>
            <TablerTableFooter
                v-if='footer'
                :limit='paging.limit'
                :total='list.total'
                :page='paging.page'
                @page='paging.page = $event'
            />
        </template>
    </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import StandardItemTraining from '../util/StandardItemTraining.vue'
import TagBadge from '../util/TagBadge.vue'
import iamHelper from '../../iam.js';
import NoAccess from '../util/NoAccess.vue';
import {
    TablerNone,
    TablerRefreshButton,
    TablerIconButton,
    TablerDropdown,
    TablerInput,
    TablerLoading,
    TablerTableFooter
} from '@tak-ps/vue-tabler'

import {
    IconFilter,
    IconGripVertical,
    IconPlus,
    IconX
} from '@tabler/icons-vue';

const props = defineProps({
    label: {
        type: String,
        default: 'Recent Trainings'
    },
    iam: {
        type: Object,
        required: true
    },
    start: {
        type: [String, Number],
        default: undefined
    },
    order: {
        type: String,
        default: 'desc'
    },
    end: {
        type: [String, Number],
        default: undefined
    },
    dragHandle: {
        type: Boolean,
        default: false
    },
    footer: {
        type: Boolean,
        default: true
    },
    auth: {
        type: Object,
        required: true
    },
    create: {
        type: Boolean,
        default: true
    },
    limit: {
        type: Number,
        default: 10
    },
    search: {
        type: Boolean,
        default: false
    },
    assigned: {
        type: Number
    },
    attendance: {
        type: Boolean,
        default: true
    },
    // Show the card's own toolbar actions
    actions: {
        type: Boolean,
        default: true
    },
    // Filter state restored from a URL query
    initial: {
        type: Object,
        default: null
    }
})

const emit = defineEmits(['query'])

const defaults = {
    filter: '',
    start: props.start,
    end: props.end,
    tag: ''
}

const KEYS = ['filter', 'start', 'end', 'tag'];

const fromQuery = (query) => {
    const filters = { ...defaults };
    if (!query) return filters;

    for (const key of KEYS) {
        if (typeof query[key] === 'string') filters[key] = query[key];
    }

    return filters;
}

const toQuery = () => {
    const query = {};

    for (const key of KEYS) {
        if (paging[key] && paging[key] !== defaults[key]) query[key] = paging[key];
    }

    return query;
}

const router = useRouter()
const loading = ref(true)
const header = ref([])
const paging = reactive({
    ...fromQuery(props.initial),
    sort: 'start_ts',
    order: props.order,
    limit: props.limit,
    page: 0
})
const list = reactive({
    total: 0,
    items: []
})
const tags = ref([])

// Kept as a comma separated string so it round-trips through the URL
const tagIds = computed(() => {
    return paging.tag.split(',').map((id) => parseInt(id, 10)).filter((id) => Number.isInteger(id));
})

const tagFor = (id) => tags.value.find((tag) => tag.id === id) || { id, name: `Tag #${id}` }

const toggleTag = (id) => {
    const ids = tagIds.value.includes(id) ? tagIds.value.filter((t) => t !== id) : [...tagIds.value, id];
    paging.tag = ids.join(',');
}

const listTags = async () => {
    const res = await window.std('/api/training-tag?limit=100&sort=name&order=asc');
    tags.value = res.items;
}
const is_iam = (permission) => iamHelper(props.iam, props.auth, permission)

const goto = () => {
    if (props.assigned) router.push(`/training?assigned=${props.assigned}`);
    else router.push('/training');
}

const listSchema = async () => {
    const schema = await window.std('/api/schema?method=GET&url=/training');
    header.value = ['title', 'dates'].map((h) => {
        return { name: h, display: true };
    });

    header.value.push(...schema.query.properties.sort.enum.map((h) => {
        return {
            name: h,
            display: false
        }
    }).filter((h) => {
        for (const hknown of header.value) {
            if (hknown.name === h.name) return false;
        }
        return true;
    }));
}

const fetch = async () => {
    loading.value = true;
    const url = window.stdurl('/api/training');
    url.searchParams.append('limit', paging.limit);
    url.searchParams.append('page', paging.page);
    url.searchParams.append('filter', paging.filter);
    url.searchParams.append('sort', paging.sort);
    url.searchParams.append('order', paging.order);

    if (paging.start) url.searchParams.append('start', paging.start);
    if (paging.end) url.searchParams.append('end', paging.end);
    if (tagIds.value.length) url.searchParams.append('tag', tagIds.value.join(','));
    if (props.assigned) url.searchParams.append('assigned', props.assigned);
    const result = await window.std(url);
    list.total = result.total;
    list.items = result.items;
    loading.value = false;
}

// Any change to what is being listed invalidates the current page
watch(() => [paging.filter, paging.start, paging.end, paging.tag], () => {
    emit('query', toQuery());
    paging.page = 0;
})

// Clicking a Tag in the list navigates to this same page with a new query
watch(() => props.initial && props.initial.tag, () => {
    Object.assign(paging, fromQuery(props.initial));
})

watch(paging, async () => {
    await fetch();
}, { deep: true })

onMounted(async () => {
    await listSchema();
    if (props.search && is_iam('Training:View')) listTags();
    await fetch();
})
</script>

<style scoped>
.filter-chip {
    transition: opacity 0.15s ease, transform 0.15s ease;
}

.filter-chip--off {
    opacity: 0.45;
}

.filter-chip:hover {
    opacity: 1;
    transform: translateY(-1px);
}
</style>
