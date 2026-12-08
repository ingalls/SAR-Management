<template>
    <TablerBadge
        class='d-inline-flex align-items-center'
        :class='{ "cursor-pointer": !!kind }'
        :role='kind ? "link" : undefined'
        :title='kind ? `Show all ${kind}s tagged ${tag.name}` : undefined'
        :background-color='tag.colour_bg || "#808080"'
        :text-color='tag.colour_txt || "#000000"'
        @click='open'
    >
        <img
            v-if='tag.icon'
            :src='tag.icon'
            alt=''
            draggable='false'
            class='me-1 user-select-none'
            :style='{ height: `${size}px`, width: `${size}px` }'
        >
        <span v-text='tag.name' />
    </TablerBadge>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { TablerBadge } from '@tak-ps/vue-tabler';

/**
 * Renders a Mission or Training Tag as a coloured badge with its optional
 * SVG logo - the tag equivalent of TeamBadge
 *
 * When `kind` is set the badge links to that list page filtered by the tag
 */
const props = defineProps({
    tag: {
        type: Object,
        required: true
    },
    kind: {
        type: String,
        default: undefined,
        validator: (kind) => ['mission', 'training'].includes(kind)
    },
    size: {
        type: Number,
        default: 14
    }
})

const router = useRouter();

function open(event) {
    if (!props.kind) return;
    event.stopPropagation();
    router.push({ path: `/${props.kind}`, query: { tag: String(props.tag.id) } });
}
</script>
