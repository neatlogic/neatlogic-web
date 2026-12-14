<template>
  <div>
    <div v-if="!items.length" class="text-grey text-center padding-md">{{ $t('page.nodata') }}</div>
    <Checkbox
      v-else-if="project"
      class="mb-sm"
      :disabled="!available.length"
      :value="!!available.length && selectedCount === available.length"
      :indeterminate="selectedCount > 0 && selectedCount < available.length"
      @on-change="$emit('select', $event ? available : [])"
    >{{ $t('page.selectall') }}</Checkbox>
    <div v-for="app in applications" :key="app.key" class="bg-op radius-sm mb-md padding-md">
      <div
        class="cursor-pointer"
        role="button"
        tabindex="0"
        :aria-expanded="String(!collapsed[app.key])"
        @click.capture="toggle(app.key)"
        @keydown.enter.prevent="toggle(app.key)"
        @keydown.space.prevent="toggle(app.key)"
      >
        <span class="text-bold text-grey fz16 mr-md" :class="collapsed[app.key] ? 'tsfont-drop-right' : 'tsfont-drop-down'">{{ app.name }}</span>
        <template v-if="collapsed[app.key]">
          <span v-for="group in app.groups" :key="group.key" class="metric-value mr-md">
            <span class="mr-xs">{{ $t('term.rdm.templatesync.kind.' + group.type) }}</span>
            <SyncOperation
              v-for="(count, action) in group.counts"
              :key="action"
              :action="action"
              :count="count"
            ></SyncOperation>
          </span>
        </template>
      </div>
      <div v-if="!collapsed[app.key]" class="pl-md">
        <div v-for="group in app.groups" :key="group.key">
          <Divider
            orientation="start"
            size="small"
            class="cursor-pointer"
            role="button"
            tabindex="0"
            :aria-expanded="String(!collapsed[group.key])"
            @click.native.capture="toggle(group.key)"
            @keydown.native.enter.prevent="toggle(group.key)"
            @keydown.native.space.prevent="toggle(group.key)"
          >
            <span class="text-bold text-grey fz14 mr-sm" :class="collapsed[group.key] ? 'tsfont-drop-right' : 'tsfont-drop-down'">{{ $t('term.rdm.templatesync.kind.' + group.type) }}</span>
            <SyncOperation
              v-for="(count, action) in group.counts"
              :key="action"
              :action="action"
              :count="count"
            ></SyncOperation>
          </Divider>
          <TsTable
            v-if="!collapsed[group.key]"
            :value="group.selected"
            :fixedHeader="false"
            :theadList="columns"
            :tbodyList="group.rows"
            keyName="key"
            multiple
            selectedRemain
            canExpand
            @toggleExpand="toggleExpand"
            @change="selectGroup(group, $event)"
          >
            <template v-slot:name="{ row }">
              <component
                :is="eventBinding"
                v-if="eventBinding && project && !row.blocked && row.action === 'bind' && project.selected.includes(row.key)"
                :name="row.name || row.appType"
                :candidates="row.candidates"
                :value="project.bindings[row.key]"
                :bindings="bindings"
                @change="$emit('bind', row, $event)"
              ></component>
              <div v-else class="text-word-break">{{ row.name || row.appType }}</div>
              <div v-if="row.type === 'attr'" class="text-tip">{{ row.after && row.after.name || row.before && row.before.name }}</div>
              <div v-if="row.error" class="text-error pre">{{ row.error }}</div>
              <div v-if="row.blocked" class="text-error pre">{{ row.blocked }}</div>
            </template>
            <template v-slot:operation="{row}">
              <SyncOperation :action="row.action"></SyncOperation>
            </template>
            <template v-slot:expand="{row}">
              <Row v-if="row._expand" :gutter="16" class="padding-md">
                <Col span="12">
                  <div class="text-title mb-sm">{{ $t('page.beforeedit') }}</div>
                  <pre class="pre text-word-break">{{ format(row.before) }}</pre>
                </Col>
                <Col span="12">
                  <div class="text-title mb-sm">{{ $t('page.afteredit') }}</div>
                  <pre class="pre text-word-break">{{ format(row.after) }}</pre>
                </Col>
              </Row>
            </template>
          </TsTable>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import ComponentManager from '@/resources/import/component-manager';
import { activeBindings } from './sync-selection';

export default {
  components: {
    SyncOperation: () => import('./sync-operation.vue'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue')
  },
  props: {
    project: Object,
    items: { type: Array, required: true }
  },
  data() {
    return { collapsed: {} };
  },
  methods: {
    // 收起分组仅隐藏明细，不影响本次同步范围。
    toggle(key) {
      this.$set(this.collapsed, key, !this.collapsed[key]);
    },
    // 每张表只管理本组的勾选，保留其他应用和类型的选择。
    selectGroup(group, keys) {
      const local = new Set(group.rows.map(row => row.key));
      this.$emit('select', this.project.selected.filter(key => !local.has(key)).concat(keys));
    },
    // TsTable 由使用方管理单行和全表展开状态，按需格式化较大的快照。
    toggleExpand(row, expanded = !row._expand) {
      this.$set(row, '_expand', expanded);
    },
    // 只展示服务端脱敏后的快照，使用文本插值处理自定义配置。
    format(value) {
      if (value == null) return '—';
      return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    }
  },
  computed: {
    eventBinding() {
      return COMMERCIAL_MODULES.includes('rdm') && (ComponentManager.getComponent('rdmEventSetting') || {}).binding;
    },
    bindings() {
      return this.project ? activeBindings(this.project) : {};
    },
    columns() {
      return [
        ...(this.project ? [{ key: 'selection' }] : []),
        { key: 'expander', width: 40 },
        { key: 'name', title: this.$t('page.name') },
        { key: 'operation', title: this.$t('page.action'), width: 180 }
      ];
    },
    available() {
      return this.rows.filter(row => !row.isDisabled).map(row => row.key);
    },
    selectedCount() {
      return this.available.filter(key => this.project.selected.includes(key)).length;
    },
    // 保留接口顺序，统计全部差异。项目级通知和应用排序归入项目组。
    applications() {
      const apps = new Map();
      const selected = new Set(this.project ? this.project.selected : []);
      this.rows.forEach(row => {
        const key = row.appType || 'project';
        if (!apps.has(key)) {
          apps.set(key, { key, name: key === 'project' ? this.$t('page.project') : row.appTypeName || key, groups: [] });
        }
        const app = apps.get(key);
        let group = app.groups.find(item => item.type === row.type);
        if (!group) {
          group = { key: key + ':' + row.type, type: row.type, counts: {}, rows: [], selected: [] };
          app.groups.push(group);
        }
        group.rows.push(row);
        if (selected.has(row.key)) group.selected.push(row.key);
        group.counts[row.action] = (group.counts[row.action] || 0) + 1;
      });
      return Array.from(apps.values());
    },
    // 表格内部会写入选中和展开标记，不能直接传递返回的配置对象。
    rows() {
      return this.items.map(item => {
        return { ...item, isDisabled: !!item.blocked || item.action === 'conflict' || (item.action === 'bind' && !this.eventBinding) };
      });
    }
  }
};
</script>
