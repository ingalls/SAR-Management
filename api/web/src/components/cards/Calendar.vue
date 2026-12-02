<template>
    <div
        class='card w-100'
        :class='{ "h-100": dragHandle }'
        :style='{ height: dragHandle ? "100%" : "calc(100vh - 12rem)" }'
    >
        <div class='card-header'>
            <IconGripVertical
                v-if='dragHandle'
                class='drag-handle cursor-move'
                :size='24'
                :stroke='1'
            />
            <h3 class='card-title'>
                Team Calendar
            </h3>

            <div class='ms-auto btn-list'>
                <template v-if='actions && is_iam(props.iam, props.auth, "Calendar:View")'>
                    <TablerIconButton
                        title='Calendar Export'
                        @click='createExport'
                    >
                        <IconFileExport
                            :size='32'
                            stroke='1'
                        />
                    </TablerIconButton>

                    <TablerDropdown>
                        <TablerIconButton
                            title='Calendar Layers'
                        >
                            <IconMenu2
                                :size='32'
                                stroke='1'
                            />
                        </TablerIconButton>

                        <template #dropdown>
                            <div
                                class='m-1'
                                @click.stop=''
                            >
                                <div class='d-flex'>
                                    <IconAmbulance
                                        class='my-1 mx-1'
                                        size='32'
                                        stroke='1'
                                    />
                                    <TablerToggle
                                        v-model='calendars.mission'
                                        label='Missions'
                                        class='w-full'
                                    />
                                </div>
                                <div class='d-flex'>
                                    <IconTruck
                                        class='my-1 mx-1'
                                        size='32'
                                        stroke='1'
                                    />
                                    <TablerToggle
                                        v-model='calendars.training'
                                        label='Trainings'
                                        class='w-full'
                                    />
                                </div>
                                <div class='d-flex'>
                                    <IconBalloon
                                        class='my-1 mx-1'
                                        size='32'
                                        stroke='1'
                                    />
                                    <TablerToggle
                                        v-model='calendars.birthday'
                                        label='Birthdays'
                                        class='w-full'
                                    />
                                </div>
                                <div class='d-flex'>
                                    <IconCalendarTime
                                        class='my-1 mx-1'
                                        size='32'
                                        stroke='1'
                                    />
                                    <TablerToggle
                                        v-model='calendars.schedule'
                                        label='Schedules'
                                        class='w-full'
                                    />
                                </div>
                            </div>
                        </template>
                    </TablerDropdown>
                </template>
                <slot name='toolbar' />
            </div>
        </div>
        <div
            v-if='is_iam(props.iam, props.auth, "Calendar:View")'
            class='card-body d-flex flex-column'
            :class='{ "calendar-compact": compact }'
        >
            <pre
                v-if='exportURL'
                v-text='exportURL'
            />

            <div
                ref='calendarEl'
                class='calendar-container flex-grow-1'
                style='width: 100%; min-height: 0;'
            />
        </div>
        <NoAccess v-else />
    </div>

    <NewEvent
        v-if='selected.shown'
        :start='selected.start'
        :end='selected.end'
        @close='selected.shown = false'
    />
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import is_iam from '../../iam.js';
import NoAccess from '../util/NoAccess.vue';
import { Calendar } from '@fullcalendar/core';
import {
    IconGripVertical,
    IconMenu2,
    IconFileExport,
    IconBalloon,
    IconAmbulance,
    IconCalendarTime,
    IconTruck
} from '@tabler/icons-vue';
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import NewEvent from '../Calendar/NewEvent.vue'
import {
    TablerToggle,
    TablerDropdown,
    TablerIconButton,
} from '@tak-ps/vue-tabler';

const props = defineProps({
    iam: {
        type: Object,
        required: true
    },
    auth: {
        type: Object,
        required: true
    },
    dragHandle: {
        type: Boolean,
        default: false
    },
    // Show the card's own toolbar actions
    actions: {
        type: Boolean,
        default: true
    }
});

const router = useRouter();
const calendarEl = ref();
const calendar = ref();
const exportURL = ref('');
let resizeObserver = null;
let resizeFrame = null;

// A narrow calendar gets a short toolbar and an agenda list instead of the month grid
const COMPACT_WIDTH = 576;
const compact = ref(false);

const toolbar = () => {
    if (compact.value) return { left: 'prev,next', center: 'title', right: 'today' };

    return {
        left: 'prev,next today',
        center: 'title',
        right: 'dayGridMonth,dayGridWeek,dayGridDay,listWeek'
    };
}
const selected = ref({
    shown: false,
    start: '',
    end: ''
})

const calendars = ref({
    mission: true,
    training: true,
    birthday: true,
    schedule: true
})

const layers = ref({
    layers: []
})

watch(calendars.value, async () => {
    calendar.value.refetchEvents();
});

watch(layers, async () => {
    calendar.value.refetchEvents();
});

onMounted(async () => {
    if (!is_iam(props.iam, props.auth, "Calendar:View")) return;

    compact.value = calendarEl.value.clientWidth < COMPACT_WIDTH;

    calendar.value = new Calendar(calendarEl.value, {
        plugins: [dayGridPlugin, interactionPlugin, listPlugin],
        headerToolbar: toolbar(),
        initialView: compact.value ? 'listMonth' : 'dayGridMonth',
        height: '100%',
        timeZone: 'local',
        selectable: true,
        unselectAuto: true,
        eventClick: async (event) => {
            router.push(event.event._def.extendedProps.path);
        },
        eventSources: async (fetchInfo, resolve, reject) => {
            try {
                let events = [];
                for (const layer of layers.value.layers) {
                    if (calendars.value[layer.id] === false) continue;

                    const url = window.stdurl(`/api/calendar/${layer.id}/events`)
                    url.searchParams.append('start', fetchInfo.startStr);
                    url.searchParams.append('end', fetchInfo.endStr);
                    events = events.concat(await window.std(url));
                }

                return resolve(events);
            } catch (err) {
                return reject(err);
            }
        },
        select: function(info) {
            const start = new Date(info.start);
            const end = new Date(info.end);

            if (info.allDay) {
                end.setDate(end.getDate() - 1);
            }

            if (
                start.getFullYear() === end.getFullYear()
                && start.getMonth() === end.getMonth()
                && start.getDate() === end.getDate()
            ) {
                start.setUTCHours(18)
                start.setUTCMinutes(0)

                end.setUTCHours(21)
                end.setUTCMinutes(0)
            } else {
                start.setUTCHours(8)
                start.setUTCMinutes(0)

                end.setUTCHours(17)
                end.setUTCMinutes(0)
            }

            selected.value.start = start.toISOString();
            selected.value.end = end.toISOString();
            selected.value.shown = true;
        },
    });

    calendar.value.render();

    layers.value = await window.std('/api/calendar');

    resizeObserver = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
            if (!calendarEl.value) return;

            const next = calendarEl.value.clientWidth < COMPACT_WIDTH;

            if (next !== compact.value) {
                compact.value = next;
                calendar.value.setOption('headerToolbar', toolbar());
                calendar.value.changeView(next ? 'listMonth' : 'dayGridMonth');
            }

            if (props.dragHandle) calendar.value.updateSize();
        });
    });
    resizeObserver.observe(calendarEl.value);
});

onUnmounted(() => {
    cancelAnimationFrame(resizeFrame);
    if (resizeObserver) {
        resizeObserver.disconnect();
    }
});

async function createExport() {
    const body = await window.std('/api/calendar/training/ical', {
        method: 'POST'
    });

    const exportURLBuilder = window.stdurl('/api/calendar/training/ical');
    exportURLBuilder.searchParams.append('token', body.token);
    exportURL.value = String(exportURLBuilder);
}
</script>

<style lang="scss">
.calendar-container {
    table {
        margin: 0px;
    }

    .fc-event{
        cursor: pointer;
    }

    table, tbody, tr {
        border-top: 0px;
    }
}

.calendar-compact {
    padding: 0.75rem;

    .fc-toolbar-title {
        font-size: 1.125rem;
    }

    .fc-header-toolbar {
        margin-bottom: 0.75rem;
    }
}
</style>
