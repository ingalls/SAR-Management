<template>
    <div>
        <div class='page-body'>
            <div
                class='container-xl dashboard'
                :class='{ "dashboard--editing": editing }'
            >
                <div class='d-flex align-items-center gap-2 mb-3'>
                    <div class='me-auto text-truncate'>
                        <div
                            class='text-secondary small'
                            v-text='today'
                        />
                        <h2
                            class='page-title text-truncate'
                            v-text='greeting'
                        />
                    </div>

                    <div
                        v-if='!loading && shown.length'
                        class='btn-list flex-nowrap'
                    >
                        <button
                            class='btn'
                            :class='{ "btn-primary": editing }'
                            type='button'
                            :title='editing ? "Done" : "Customize"'
                            @click='editing = !editing'
                        >
                            <IconCheck
                                v-if='editing'
                                class='me-sm-2'
                                :size='20'
                                :stroke='1.5'
                            />
                            <IconLayoutDashboard
                                v-else
                                class='me-sm-2'
                                :size='20'
                                :stroke='1.5'
                            />
                            <span
                                class='d-none d-sm-inline'
                                v-text='editing ? "Done" : "Customize"'
                            />
                        </button>
                        <button
                            class='btn'
                            :class='{ "btn-primary": !editing }'
                            type='button'
                            title='Add Widget'
                            :disabled='!missingWidgets.length'
                            @click='explorer = true'
                        >
                            <IconLayoutGridAdd
                                class='me-sm-2'
                                :size='20'
                                :stroke='1.5'
                            />
                            <span class='d-none d-sm-inline'>Add Widget</span>
                        </button>
                    </div>
                </div>

                <div
                    v-if='editing'
                    class='alert alert-info d-flex align-items-center py-2 mb-3'
                    role='status'
                >
                    <IconArrowsMove
                        class='me-2 flex-shrink-0'
                        :size='20'
                        :stroke='1.5'
                    />
                    <span v-if='desktop'>Drag a widget by its header to move it, pull an edge to resize it, or remove it with its trash button. Changes are saved as you go.</span>
                    <span v-else>Remove a widget with its trash button. Moving and resizing widgets needs a wider screen.</span>
                </div>

                <TablerLoading
                    v-if='loading'
                    desc='Loading Dashboard'
                />
                <div
                    v-else-if='!shown.length'
                    class='card card-body align-items-center text-center py-5'
                >
                    <span class='avatar avatar-xl bg-primary-lt mb-3'>
                        <IconLayoutDashboard
                            :size='40'
                            :stroke='1.5'
                        />
                    </span>
                    <h2 class='mb-2'>
                        Build your dashboard
                    </h2>
                    <p class='text-secondary mb-4'>
                        Pick the widgets you want to see every time you open the app.
                    </p>
                    <button
                        class='btn btn-primary'
                        type='button'
                        @click='explorer = true'
                    >
                        <IconLayoutGridAdd
                            class='me-2'
                            :size='20'
                            :stroke='1.5'
                        />
                        Browse Widgets
                    </button>
                </div>
                <div
                    v-else-if='desktop'
                    ref='gridstack'
                    class='grid-stack dashboard-grid'
                >
                    <div
                        v-for='card in shown'
                        :key='card.id'
                        class='grid-stack-item'
                        :gs-x='card.x'
                        :gs-y='card.y'
                        :gs-w='card.w'
                        :gs-h='card.h'
                        :gs-min-h='card.widget.minH'
                        :gs-id='card.id'
                    >
                        <div class='grid-stack-item-content'>
                            <component
                                :is='card.widget.component'
                                v-bind='card.widget.props(props.auth)'
                                :iam='props.iam'
                                :auth='props.auth'
                                :drag-handle='true'
                                :actions='!editing'
                            >
                                <template
                                    v-if='editing'
                                    #toolbar
                                >
                                    <TablerIconButton
                                        title='Remove Widget'
                                        @click='removeCard(card.id)'
                                    >
                                        <IconTrash
                                            class='text-danger'
                                            :size='32'
                                            :stroke='1'
                                        />
                                    </TablerIconButton>
                                </template>
                            </component>
                        </div>
                    </div>
                </div>
                <div
                    v-else
                    class='dashboard-stack d-flex flex-column gap-3'
                >
                    <div
                        v-for='card in shown'
                        :key='card.id'
                        :style='{ height: card.widget.stackHeight }'
                    >
                        <component
                            :is='card.widget.component'
                            v-bind='card.widget.props(props.auth)'
                            :iam='props.iam'
                            :auth='props.auth'
                            :drag-handle='true'
                            :actions='!editing'
                        >
                            <template
                                v-if='editing'
                                #toolbar
                            >
                                <TablerIconButton
                                    title='Remove Widget'
                                    @click='removeCard(card.id)'
                                >
                                    <IconTrash
                                        class='text-danger'
                                        :size='32'
                                        :stroke='1'
                                    />
                                </TablerIconButton>
                            </template>
                        </component>
                    </div>
                </div>
            </div>
        </div>

        <WidgetExplorer
            v-if='explorer'
            :added='cards.map(c => c.name)'
            @add='addCard($event)'
            @close='explorer = false'
        />
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useTemplateRef, nextTick } from 'vue';
import 'gridstack/dist/gridstack.min.css';
import WidgetExplorer from './Home/WidgetExplorer.vue';
import widgets from './Home/widgets.js';
import { GridStack } from 'gridstack';
import moment from 'moment';
import { TablerLoading, TablerIconButton } from '@tak-ps/vue-tabler';
import {
    IconCheck,
    IconTrash,
    IconArrowsMove,
    IconLayoutGridAdd,
    IconLayoutDashboard
} from '@tabler/icons-vue';

const COLUMNS = 12;

const props = defineProps({
    iam: {
        type: Object,
        required: true
    },
    auth: {
        type: Object,
        required: true
    }
});

const gridstack = useTemplateRef('gridstack');

const loading = ref(true);
const explorer = ref(false);
const editing = ref(false);
const cards = ref([]);
let grid = null;

// Below the md breakpoint widgets stack in a single column at their natural height
const media = window.matchMedia('(min-width: 768px)');
const desktop = ref(media.matches);
const onMedia = (event) => { desktop.value = event.matches; };

const today = moment().format('dddd, MMMM D');

const fname = ref('');

const greeting = computed(() => {
    const hour = new Date().getHours();
    const period = hour < 12 ? 'morning' : (hour < 18 ? 'afternoon' : 'evening');
    return fname.value ? `Good ${period}, ${fname.value}` : `Good ${period}`;
});

// Reading order, which is also the order of the single column layout
const shown = computed(() => {
    return cards.value
        .map((card) => ({ ...card, widget: widgets.find((w) => w.name === card.name) }))
        .filter((card) => card.widget)
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));
});

const missingWidgets = computed(() => {
    const currentNames = cards.value.map(c => c.name);
    return widgets.filter(w => !currentNames.includes(w.name));
});

const destroyGrid = () => {
    if (!grid) return;
    grid.destroy(false);
    grid = null;
}

const initGrid = () => {
    destroyGrid();
    if (!gridstack.value) return;

    grid = GridStack.init({
        column: COLUMNS,
        minRow: 1,
        margin: 8,
        cellHeight: 50,
        staticGrid: !editing.value,
        draggable: {
            handle: '.card-header',
            cancel: '.btn-list, a, button, input, select'
        },
        resizable: {
            handles: 'e, se, s, sw, w'
        }
    }, gridstack.value);

    grid.on('change', saveLayout);
}

const saveLayout = async () => {
    if (!grid || !editing.value) return;

    for (const item of grid.save(false)) {
        const card = cards.value.find((c) => String(c.id) === String(item.id));
        if (!card) continue;

        const next = { x: item.x ?? 0, y: item.y ?? 0, w: item.w ?? 1, h: item.h ?? 1 };
        if (Object.keys(next).every((key) => card[key] === next[key])) continue;

        Object.assign(card, next);

        await window.std(`/api/user/${props.auth.id}/dashboard/${card.id}`, {
            method: 'PATCH',
            body: next
        });
    }
}

const addCard = async (widget) => {
    const w = widget.w || 6;
    const h = widget.h || 8;
    let x = 0;
    let y = cards.value.reduce((bottom, card) => Math.max(bottom, card.y + card.h), 0);

    if (grid) {
        search: for (let checkY = 0; checkY < y; checkY++) {
            for (let checkX = 0; checkX <= COLUMNS - w; checkX++) {
                if (grid.isAreaEmpty(checkX, checkY, w, h)) {
                    x = checkX;
                    y = checkY;
                    break search;
                }
            }
        }
    }

    await window.std(`/api/user/${props.auth.id}/dashboard`, {
        method: 'POST',
        body: { name: widget.name, x, y, w, h }
    });

    await loadCards();
}

const removeCard = async (id) => {
    await window.std(`/api/user/${props.auth.id}/dashboard/${id}`, {
        method: 'DELETE'
    });

    await loadCards();
}

const loadCards = async () => {
    const res = await window.std(`/api/user/${props.auth.id}/dashboard`);
    cards.value = res.items;
    loading.value = false;

    await nextTick();
    initGrid();
}

watch(editing, () => {
    if (grid) grid.setStatic(!editing.value);
});

watch(desktop, async () => {
    editing.value = false;
    destroyGrid();
    await nextTick();
    initGrid();
});

onMounted(async () => {
    media.addEventListener('change', onMedia);
    window.std(`/api/user/${props.auth.id}`).then((user) => { fname.value = user.fname; }).catch(() => {});
    await loadCards();
});

onBeforeUnmount(() => {
    media.removeEventListener('change', onMedia);
    destroyGrid();
});
</script>

<style scoped>
/* Line the outer edge of the widgets up with the page header */
.dashboard-grid {
    margin: -8px;
}

.dashboard :deep(.card) {
    display: flex;
    flex-direction: column;
}

.dashboard :deep(.card > .card-header) {
    flex: 0 0 auto;
    min-height: 3.25rem;
    padding: 0.5rem 0.75rem 0.5rem 1rem;
}

.dashboard :deep(.card > .card-header .card-title) {
    font-size: 1rem;
    font-weight: 600;
}

/* The header stays put and the body of a widget scrolls inside its cell */
.dashboard-grid :deep(.grid-stack-item-content) {
    overflow: visible;
}

.dashboard-grid :deep(.grid-stack-item-content > .card) {
    height: 100%;
    overflow: hidden;
}

.dashboard-grid :deep(.grid-stack-item-content > .card > :not(.card-header)) {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
}

.dashboard :deep(.drag-handle) {
    display: none;
}

.dashboard--editing .dashboard-grid :deep(.drag-handle) {
    display: block;
    margin-left: -0.5rem;
    color: var(--tblr-secondary);
}

.dashboard--editing .dashboard-grid :deep(.card > .card-header) {
    cursor: grab;
}

.dashboard--editing :deep(.grid-stack-item-content > .card) {
    border-style: dashed;
    border-color: var(--tblr-primary);
}

.dashboard-grid :deep(.grid-stack-placeholder > .placeholder-content) {
    border: 2px dashed var(--tblr-primary);
    border-radius: var(--tblr-border-radius);
    background-color: rgba(var(--tblr-primary-rgb), 0.06);
}
</style>
