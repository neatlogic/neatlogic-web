<template>
  <TsStepList
    :value="value"
    :itemList="itemList"
    :itemKey="stepKey"
    :canDrag="editable"
    :dragOptions="dragOptions"
    :highlightedIndexes="highlightedIndexes"
    @input="$emit('input', $event)"
    @reorder="$emit('reorder', $event)"
  >
    <template v-slot:header="{ item, index }">
      <div class="fz16 text-bold">{{ item.apiName || item.apiToken || '-' }}</div>
      <div v-if="item.apiName && item.apiToken && item.apiName !== item.apiToken" class="text-grey fz10 mt-xs">{{ item.apiToken }}</div>
      <div v-if="editable && (relations[index].upstream.length || relations[index].downstream.length)" class="mt-xs">
        <template v-for="direction in ['upstream', 'downstream']">
          <Poptip
            v-for="entry in relations[index][direction]"
            :key="direction + entry.index"
            class="mr-sm"
            trigger="hover"
            placement="bottom-start"
            transfer
            @click.native.stop
            @on-popper-show="hoveredEntry = entry"
            @on-popper-hide="clearHighlight(entry)"
          >
            <CommonStatus
              :statusValue="direction === 'upstream' ? 'running' : 'saved'"
              :statusName="$t('term.framework.selfcheck.' + direction, { step: entry.index + 1, name: itemList[entry.index].apiName || itemList[entry.index].apiToken })"
            ></CommonStatus>
            <div slot="content">
              <div class="text-bold mb-xs">{{ itemList[entry.index].apiName || itemList[entry.index].apiToken }}</div>
              <div v-for="ref in entry.refs" :key="ref.name">
                <span class="mr-sm">{{ ref.name }}</span>
                <span v-for="field in ref.fields" :key="field" class="text-grey mr-xs">{{ $t('term.framework.selfcheck.' + field) }}</span>
              </div>
            </div>
          </Poptip>
        </template>
      </div>
    </template>
    <template v-slot:meta="{ item }">
      <span v-if="!isRunMode && item.apiToken && !item.apiRisk" class="text-warning">{{ $t('term.framework.selfcheck.targetunavailable') }}</span>
      <span v-if="item.apiRisk === 'EXTERNAL_EFFECT'" class="text-warning tsfont-warning-s">{{ $t('term.framework.selfcheck.real') }}</span>
      <span v-if="item.executionConfig && (item.executionConfig.pollInterval || item.executionConfig.pollTimeout)">
        {{ $t(item.executionConfig.pollInterval ? 'term.framework.selfcheck.interval' : 'term.framework.selfcheck.limit') }}
        {{ item.executionConfig.pollInterval || item.executionConfig.pollTimeout }} {{ $t('page.second') }} ·
        <span v-if="isRunMode">{{ (item.attempts || []).length }}/</span>{{ item.executionConfig.maxAttempts }} {{ $t('page.times') }}
      </span>
      <span v-else-if="editable">{{ $t('term.framework.selfcheck.once') }}</span>
      <span v-if="editable && item.executionConfig && item.executionConfig.stopOnFailure" class="text-grey">{{ $t('term.framework.selfcheck.stop') }}</span>
      <template v-if="isRunMode">
        <CommonStatus :statusName="getStatusText(item.status)" :statusValue="getCommonStatusValue(item.status)"></CommonStatus>
        <span>
          <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.duration') }}</span>
          <template v-if="item.durationMs != null">{{ item.durationMs | formatTimeCost({ unitNumber: 1, unit: 'millisecond' }) }}</template>
          <template v-else>-</template>
        </span>
        <div v-if="item.cleanupStatus" class="flex-start">
          <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.cleanupstatus') }}</span>
          <CommonStatus :statusName="getStatusText(item.cleanupStatus)" :statusValue="getCommonStatusValue(item.cleanupStatus)"></CommonStatus>
        </div>
      </template>
      <template v-else>
        <div class="flex-start">
          <span class="text-grey mr-xs">{{ $t('page.isactive') }}</span>
          <CommonStatus :statusValue="isActive(item) ? 'succeed' : 'saved'" :statusName="$t(isActive(item) ? 'page.yes' : 'page.no')"></CommonStatus>
        </div>
        <div class="flex-start">
          <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.scriptstatus') }}</span>
          <CommonStatus :statusValue="isScriptValid(item) ? 'succeed' : 'failed'" :statusName="$t(isScriptValid(item) ? 'term.framework.selfcheck.valid' : 'term.framework.selfcheck.invalid')"></CommonStatus>
        </div>
      </template>
    </template>
    <template v-if="editable" v-slot:actions="{ item, index }">
      <slot name="actions" :item="item" :index="index"></slot>
    </template>
    <template v-slot:content="{ item }">
      <div class="bg-op radius-md padding-md">
        <SelfCheckExecutionResult
          v-if="isRunMode"
          :key="item.id"
          :result="item"
          :stepMode="true"
        ></SelfCheckExecutionResult>
        <ScenarioItemPreview v-else :item="item"></ScenarioItemPreview>
      </div>
    </template>
  </TsStepList>
</template>
<script>
import { stepRelations } from './selfcheck-condition.js';
import runDisplay from './selfcheck-run-display.js';

export default {
  components: {
    TsStepList: () => import('@/resources/components/TsStepList/TsStepList.vue'),
    ScenarioItemPreview: () => import('./scenario-item-preview.vue'),
    SelfCheckExecutionResult: () => import('./execution-result.vue')
  },
  mixins: [runDisplay],
  props: {
    itemList: { type: Array, required: true },
    value: { type: Array, required: true },
    isRunMode: Boolean,
    editable: Boolean
  },
  data() {
    return { hoveredEntry: null };
  },
  methods: {
    /** 移动到相邻标签时忽略上一条延迟触发的隐藏事件。 */
    clearHighlight(entry) {
      if (this.hoveredEntry === entry) this.hoveredEntry = null;
    },
    /** 范围边界使用移动前的步骤编号，非连续落点使用移动后的序号。 */
    dragTip({ min, max, positions }) {
      const prefix = 'term.framework.selfcheck.';
      if (this.itemList.length === 1) return this.$t(prefix + 'sortsingle');
      if (min === max) return this.$t(prefix + 'sortlocked');
      if (positions) return this.$t(prefix + 'sortpositions', { steps: positions.map(i => i + 1).join(', ') });
      if (min === 0 && max === this.itemList.length - 1) return this.$t(prefix + 'sortfree');
      if (min === 0) return this.$t(prefix + 'sortbefore', { step: max + 2 });
      if (max === this.itemList.length - 1) return this.$t(prefix + 'sortafter', { step: min });
      return this.$t(prefix + 'sortbetween', { from: min, to: max + 2 });
    },
    /** 草稿标识仅在检查项首次保存前使用。 */
    stepKey(item) {
      return item.id || item.draftId;
    },
    /** 沿用后端激活开关，不创建额外的显示字段。 */
    isActive(item) {
      return item.isActive === 1 || item.isActive === true;
    },
    /** 脚本有效性由后端配置快照直接决定。 */
    isScriptValid(item) {
      return item.isScriptValid === 1 || item.isScriptValid === true;
    }
  },
  computed: {
    /** 只有编辑页需要计算依赖和可移动范围。 */
    relations() {
      return this.editable ? stepRelations(this.itemList) : [];
    },
    /** 仅高亮悬停的关联项，排序或配置变化后忽略旧关联。 */
    highlightedIndexes() {
      const entry = this.hoveredEntry;
      if (!entry || !this.relations.some(row => row.upstream.includes(entry) || row.downstream.includes(entry))) return [];
      return [entry.index];
    },
    /** 只有当前落点可用时替换为锁定图标。 */
    dragOptions() {
      return this.relations.map(relation => ({ locked: relation.min === relation.max, tip: this.dragTip(relation) }));
    }
  }
};
</script>
