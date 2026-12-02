import {
    IconChecklist,
    IconSchool,
    IconCalendar,
    IconPhoneCall,
    IconAmbulance,
    IconCertificate
} from '@tabler/icons-vue';
import moment from 'moment';
import IssuesCard from '../cards/Issues.vue';
import TrainingsCard from '../cards/Trainings.vue';
import CalendarCard from '../cards/Calendar.vue';
import OnCallCard from '../cards/OnCall.vue';
import MissionMiniCard from '../cards/MissionsMini.vue';
import TrainingMiniCard from '../cards/TrainingMini.vue';

/**
 * Registry of widgets that can be added to the personal dashboard.
 *
 * name: stored in the user_dashboard table and used by Home.vue to render the card
 * w/h: default gridstack size when the widget is first added (12 column grid, 50px rows)
 * minH: smallest height the widget can be resized to
 * component/props: the card rendered for the widget and the props it is given
 * stackHeight: fixed height in the single column layout for widgets that fill their container
 */
export default [
    {
        name: 'Issues',
        label: 'Issues',
        category: 'Operations',
        icon: IconChecklist,
        description: 'Track active missions and tasks assigned across the team.',
        w: 6,
        h: 8,
        minH: 4,
        component: IssuesCard,
        props: () => ({ limit: 5, create: false, footer: false })
    },
    {
        name: 'Trainings',
        label: 'Trainings',
        category: 'Training',
        icon: IconSchool,
        description: 'View upcoming training events for the next month.',
        w: 6,
        h: 8,
        minH: 4,
        component: TrainingsCard,
        props: () => ({
            limit: 5,
            order: 'asc',
            attendance: false,
            create: false,
            footer: false,
            start: moment().subtract(1, 'day').format(),
            end: moment().add(1, 'month').format()
        })
    },
    {
        name: 'Calendar',
        label: 'Calendar',
        category: 'Operations',
        icon: IconCalendar,
        description: 'View upcoming missions and trainings on a calendar.',
        w: 6,
        h: 12,
        minH: 8,
        component: CalendarCard,
        props: () => ({}),
        stackHeight: '34rem'
    },
    {
        name: 'OnCall',
        label: 'On-Call',
        category: 'Operations',
        icon: IconPhoneCall,
        description: 'See who is currently on-call for each schedule.',
        w: 6,
        h: 6,
        minH: 4,
        component: OnCallCard,
        props: () => ({})
    },
    {
        name: 'MissionRate',
        label: 'My Mission Rate',
        category: 'Personal',
        icon: IconAmbulance,
        description: 'Your mission attendance rate for the year, quarter, or all time.',
        w: 4,
        h: 3,
        minH: 3,
        component: MissionMiniCard,
        props: (auth) => ({ assigned: auth.id, label: 'My Mission Rate' })
    },
    {
        name: 'TrainingRate',
        label: 'My Training Rate',
        category: 'Personal',
        icon: IconCertificate,
        description: 'Your attendance rate for required trainings for the year, quarter, or all time.',
        w: 4,
        h: 3,
        minH: 3,
        component: TrainingMiniCard,
        props: (auth) => ({ assigned: auth.id, label: 'My Training Rate' })
    }
];
