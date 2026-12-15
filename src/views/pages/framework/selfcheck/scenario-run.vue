<template>
  <div>
    <TsContain>
      <template v-slot:navigation>
        <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
      </template>
      <template v-slot:topLeft>
        <span>{{ pageTitle }}</span>
        <CommonStatus
          v-if="isRunMode && runData.status"
          class="ml-xs"
          :statusName="getStatusText(runData.status)"
          :statusValue="getCommonStatusValue(runData.status)"
        ></CommonStatus>
      </template>
      <template v-slot:topRight>
        <div class="action-group">
          <div v-if="countdownTimer" class="action-item">
            <span class="countdown-clock" :style="countdownClockStyle" :title="countdownText"></span>
          </div>
          <div class="action-item">
            <Button
              v-auth="['SELF_CHECK_EXECUTE']"
              type="primary"
              :loading="executing"
              :disabled="isExecuteDisabled"
              @click="executeScenario"
            >{{ $t(isRunMode ? 'page.reexecute' : 'page.execute') }}</Button>
          </div>
        </div>
      </template>
      <template v-slot:content>
        <Loading :loadingShow="loading" type="fix"></Loading>
        <div class="padding-md mb-md">
          <div class="fz20 text-bold mb-sm">{{ pageTitle }}</div>
          <div v-if="!isRunMode && scenarioData.description" class="text-grey text-word-break mb-md">{{ scenarioData.description }}</div>
          <Row :gutter="24" type="flex" align="middle">
            <Col
              :xs="12"
              :sm="8"
              :lg="metricSpan"
              class="mb-sm"
            >
              <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.stepview.total') }}</span>
              <Badge :text="String(totalCount)" type="primary"></Badge>
            </Col>
            <Col
              v-if="!isRunMode"
              :xs="12"
              :sm="8"
              :lg="metricSpan"
              class="mb-sm"
            >
              <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.stepview.active') }}</span>
              <Badge :text="String(activeCount)" type="success"></Badge>
            </Col>
            <template v-else>
              <Col
                :xs="12"
                :sm="8"
                :lg="metricSpan"
                class="mb-sm"
              >
                <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.stepview.completed') }}</span>
                <Badge :text="String(completedCount)" type="info"></Badge>
              </Col>
              <Col
                :xs="12"
                :sm="8"
                :lg="metricSpan"
                class="mb-sm"
              >
                <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.stepview.success') }}</span>
                <Badge :text="String(successCount)" type="success"></Badge>
              </Col>
              <Col
                :xs="12"
                :sm="8"
                :lg="metricSpan"
                class="mb-sm"
              >
                <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.stepview.failed') }}</span>
                <Badge :text="String(failedCount)" type="error"></Badge>
              </Col>
              <Col
                v-if="skippedCount || abortedCount"
                :xs="12"
                :sm="8"
                :lg="4"
                class="mb-sm"
              >
                <span v-if="skippedCount" class="mr-xs">
                  <span class="text-grey mr-xs">{{ getStatusText('SKIPPED') }}</span>
                  <Badge :text="String(skippedCount)" type="warning"></Badge>
                </span>
                <span v-if="abortedCount" class="mr-xs">
                  <span class="text-grey mr-xs">{{ getStatusText('ABORTED') }}</span>
                  <Badge :text="String(abortedCount)" type="warning"></Badge>
                </span>
              </Col>
              <Col
                :xs="12"
                :sm="8"
                :lg="4"
                class="mb-sm"
              >
                <span class="text-grey mr-xs">{{ $t('term.framework.selfcheck.duration') }}</span>
                <span v-if="runData.durationMs != null">{{ runData.durationMs | formatTimeCost({ unitNumber: 1, unit: 'millisecond' }) }}</span>
                <span v-else>-</span>
              </Col>
              <Col
                v-if="runData.executorUuid"
                :xs="12"
                :sm="8"
                :lg="4"
                class="mb-sm"
              >
                <div class="flex-start">
                  <span class="text-grey mr-xs">{{ $t('page.executeuser') }}</span>
                  <UserCard :uuid="runData.executorUuid"></UserCard>
                </div>
              </Col>
            </template>
          </Row>
        </div>
        <div v-if="refreshFailed" class="text-warning mb-md">
          {{ $t('term.framework.selfcheck.runloadfailed') }}
          <span class="text-href ml-xs" @click="retryRunQuery">{{ $t('page.retry') }}</span>
        </div>
        <div v-if="isRunMode && runData.errorMessage" class="bg-op radius-md padding-md mb-md text-error text-word-break">
          <span class="tsfont-warning-s mr-xs" aria-hidden="true"></span>{{ runData.errorMessage }}
        </div>
        <div class="bg-op radius-md padding-md">
          <div class="flex-between mb-sm">
            <span class="fz16">{{ $t(isRunMode ? 'term.framework.selfcheck.stepview.results' : 'term.framework.selfcheck.stepview.prepare') }}</span>
            <Button v-if="stepItemList.length > 1" type="text" @click="toggleAll">
              <span :class="allExpanded ? 'tsfont-drop-down' : 'tsfont-drop-right'">{{ $t(allExpanded ? 'page.putawayall' : 'page.expandall') }}</span>
            </Button>
          </div>
          <TsStepList :value="expandedItemIds" :itemList="stepItemList" @input="setExpandedItems">
            <template v-slot:header="{ item }">
              <div class="fz16 text-bold">{{ item.apiName || item.apiToken || '-' }}</div>
              <div v-if="item.apiName && item.apiToken && item.apiName !== item.apiToken" class="text-grey fz10 mt-xs">{{ item.apiToken }}</div>
            </template>
            <template v-slot:meta="{ item }">
              <span v-if="item.apiRisk === 'EXTERNAL_EFFECT'" class="text-warning tsfont-warning-s">{{ $t('term.framework.selfcheck.real') }}</span>
              <span v-if="item.executionConfig && (item.executionConfig.pollInterval || item.executionConfig.pollTimeout)">
                {{ $t(item.executionConfig.pollInterval ? 'term.framework.selfcheck.interval' : 'term.framework.selfcheck.limit') }}
                {{ item.executionConfig.pollInterval || item.executionConfig.pollTimeout }} {{ $t('page.second') }} ·
                <span v-if="isRunMode">{{ (item.attempts || []).length }}/</span>{{ item.executionConfig.maxAttempts }} {{ $t('page.times') }}
              </span>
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
            <template v-slot:content="{ item }">
              <SelfCheckExecutionResult
                v-if="isRunMode"
                :key="item.id"
                :result="item"
                :stepMode="true"
              ></SelfCheckExecutionResult>
              <ScenarioItemPreview v-else :key="item.id" :item="item"></ScenarioItemPreview>
            </template>
          </TsStepList>
          <div v-if="!loading && !refreshFailed && !stepItemList.length" class="text-grey padding-md text-center">
            {{ $t(isRunMode && isAutoRefreshing ? 'term.framework.selfcheck.stepview.waiting' : 'page.nodata') }}
          </div>
        </div>
      </template>
    </TsContain>
    <TsDialog
      v-if="pendingRun"
      v-bind="confirmDialog"
      :title="$t('page.warning')"
      @on-close="pendingRun = null"
      @on-ok="confirmRun"
    >{{ $t('term.framework.selfcheck.external') }}</TsDialog>
  </div>
</template>
<script>
import runDisplay from './selfcheck-run-display.js';
import { isFailedItem, isSucceededItem, isCompletedItem, getPreferredItem } from './selfcheck-run-utils.js';

export default {
  name: 'SelfCheckScenarioRun',
  components: {
    TsContain: () => import('@/resources/components/TsContain/TsContain.vue'),
    TsStepList: () => import('@/resources/components/TsStepList/TsStepList.vue'),
    UserCard: () => import('@/resources/components/UserCard/UserCard.vue'),
    ScenarioItemPreview: () => import('./scenario-item-preview.vue'),
    SelfCheckExecutionResult: () => import('./execution-result.vue')
  },
  mixins: [runDisplay],
  data() {
    return {
      loading: false,
      executing: false,
      pendingRun: null,
      confirmDialog: { isShow: true, width: '500px' },
      refreshFailures: 0,
      scenarioData: { itemList: [] },
      runData: {},
      runItemList: [],
      expandedItemIds: [],
      hasManualSelection: false,
      pageVersion: 0,
      runRequestId: 0,
      pollTimer: null,
      countdownTimer: null,
      refreshInterval: 2000,
      refreshStartTime: null,
      refreshCountdown: 0
    };
  },
  created() {
    this.loadPage();
  },
  beforeDestroy() {
    this.pageVersion++;
    clearTimeout(this.pollTimer);
    this.clearRefreshCountdown();
  },
  methods: {
    /** 切换场景或运行记录时清空选择，并使旧请求失效。 */
    loadPage() {
      this.pageVersion++;
      clearTimeout(this.pollTimer);
      this.clearRefreshCountdown();
      this.pendingRun = null;
      this.refreshFailures = 0;
      this.expandedItemIds = [];
      this.hasManualSelection = false;
      this.scenarioData = { itemList: [] };
      this.runData = {};
      this.runItemList = [];
      this.loading = false;
      this.executing = false;
      if (this.isRunMode) {
        this.getRun();
      } else {
        this.getScenario();
      }
    },
    /** 只接收当前页面的配置响应，默认展开首个启用项。 */
    async getScenario() {
      const scenarioId = this.$route.query.scenarioId;
      const pageVersion = this.pageVersion;
      if (!scenarioId) {
        return;
      }
      this.loading = true;
      try {
        const res = await this.$api.framework.selfcheck.getScenario({ id: scenarioId });
        if (pageVersion === this.pageVersion && res.Status === 'OK') {
          this.scenarioData = res.Return || { itemList: [] };
          const firstActive = (this.scenarioData.itemList || []).find(this.isActive);
          this.expandedItemIds = firstActive ? [firstActive.id] : [];
        }
      } catch (error) {
        // 请求错误由公共 API 层提示，页面保持当前数据。
      } finally {
        if (pageVersion === this.pageVersion) {
          this.loading = false;
        }
      }
    },
    /** 轮询只更新后端运行快照；并发请求或切页后忽略旧响应。 */
    async getRun() {
      clearTimeout(this.pollTimer);
      this.clearRefreshCountdown();
      const runId = this.$route.query.runId;
      const pageVersion = this.pageVersion;
      const requestId = ++this.runRequestId;
      if (!runId) {
        return;
      }
      if (!this.runData.id && !this.runData.runId) {
        this.loading = true;
      }
      try {
        const res = await this.$api.framework.selfcheck.getRun({ runId });
        if (pageVersion !== this.pageVersion || requestId !== this.runRequestId) {
          return;
        }
        if (res.Status === 'OK' && res.Return) {
          this.refreshFailures = 0;
          const result = res.Return;
          this.runData = result.run || result;
          this.runItemList = result.itemList || this.runData.itemList || [];
          if (!this.hasManualSelection) {
            const preferred = getPreferredItem(this.runItemList);
            this.expandedItemIds = preferred ? [preferred.id] : [];
          }
        } else {
          this.refreshFailures++;
        }
      } catch (error) {
        if (pageVersion === this.pageVersion && requestId === this.runRequestId) {
          this.refreshFailures++;
        }
      } finally {
        if (pageVersion === this.pageVersion && requestId === this.runRequestId) {
          this.loading = false;
          // 只重试读取结果，连续失败三次后暂停，避免重复执行真实操作。
          if (!this.refreshFailed && (this.isAutoRefreshing || this.refreshFailures)) {
            this.startRefreshCountdown();
            this.pollTimer = setTimeout(() => this.getRun(), this.refreshInterval);
          }
        }
      }
    },
    /** 恢复当前记录的查询，保留已展开的结果。 */
    retryRunQuery() {
      this.refreshFailures = 0;
      this.getRun();
    },
    /** 用户展开或收起后保留选择，轮询不再自动切换步骤。 */
    setExpandedItems(ids) {
      this.hasManualSelection = true;
      this.expandedItemIds = ids;
    },
    /** 按当前列表批量展开或收起，轮询时沿用用户的选择。 */
    toggleAll() {
      this.setExpandedItems(this.allExpanded ? [] : this.stepItemList.map(item => item.id));
    },
    /** 基于当前场景创建新运行；历史结果使用后端场景标识，启用和并发约束交由后端校验。 */
    async executeScenario() {
      if (this.pendingRun || this.executing || this.loading || this.isAutoRefreshing || (this.isRunMode && !this.runData.scenarioId)) {
        return;
      }
      if (!this.isRunMode && this.scenarioData.status !== 'ENABLED') {
        this.$Message.warning(this.$t('term.framework.selfcheck.onlyenabledcanrun'));
        return;
      }
      const pageVersion = this.pageVersion;
      const scenarioId = this.isRunMode ? this.runData.scenarioId : this.scenarioData.id;
      this.executing = true;
      try {
        // 历史重跑使用当前启用的配置，避免漏报刚加入的外部操作。
        const latest = await this.$api.framework.selfcheck.getScenario({ id: scenarioId });
        if (this.pageVersion !== pageVersion || latest.Status !== 'OK' || !latest.Return) {
          return;
        }
        if (latest.Return.status !== 'ENABLED') {
          this.$Message.warning(this.$t('term.framework.selfcheck.onlyenabledcanrun'));
          return;
        }
        const run = { scenarioId, version: latest.Return.version };
        if ((latest.Return.itemList || []).some(item => this.isActive(item) && item.apiRisk === 'EXTERNAL_EFFECT')) {
          this.pendingRun = run;
          return;
        }
        await this.startRun(run);
      } catch (error) {
        // 获取最新配置失败时由公共接口层提示，禁止继续创建执行记录。
      } finally {
        if (pageVersion === this.pageVersion) {
          this.executing = false;
        }
      }
    },
    /** 先关闭弹窗并消费本次确认，避免连点或切页后再次提交。 */
    confirmRun() {
      const run = this.pendingRun;
      this.pendingRun = null;
      if (run && !this.executing) {
        return this.startRun(run);
      }
    },
    /** 仅提交已核对的场景和版本，跳转完成前禁止重复执行。 */
    async startRun(run) {
      const pageVersion = this.pageVersion;
      this.executing = true;
      try {
        const res = await this.$api.framework.selfcheck.createRun(run);
        if (pageVersion === this.pageVersion && res.Status === 'OK' && res.Return && res.Return.runId) {
          await this.$router.replace({ name: 'scenario-run', query: { scenarioId: run.scenarioId, runId: res.Return.runId } });
        }
      } catch (error) {
        // 创建失败沿用公共错误提示，并恢复执行按钮。
      } finally {
        if (pageVersion === this.pageVersion) {
          this.executing = false;
        }
      }
    },
    /** 沿用后端激活开关，不创建额外的显示字段。 */
    isActive(item) {
      return item.isActive === 1 || item.isActive === true;
    },
    /** 脚本有效性由后端配置快照直接决定。 */
    isScriptValid(item) {
      return item.isScriptValid === 1 || item.isScriptValid === true;
    },
    /** 按自动刷新间隔更新公共倒计时钟。 */
    startRefreshCountdown() {
      this.clearRefreshCountdown();
      this.refreshStartTime = Date.now();
      this.refreshCountdown = this.refreshInterval;
      this.countdownTimer = this.$utils.setInterval(() => {
        this.refreshCountdown = Math.max(this.refreshInterval - (Date.now() - this.refreshStartTime), 0);
      }, 200);
    },
    /** 销毁轮询倒计时，避免切换记录后遗留计时器。 */
    clearRefreshCountdown() {
      if (this.countdownTimer) {
        this.countdownTimer.clear();
        this.countdownTimer = null;
      }
      this.refreshStartTime = null;
      this.refreshCountdown = 0;
    }
  },
  computed: {
    isRunMode() {
      return !!this.$route.query.runId;
    },
    pageIdentity() {
      return `${this.$route.query.scenarioId || ''}:${this.$route.query.runId || ''}`;
    },
    pageTitle() {
      if (this.isRunMode) {
        return this.runData.scenarioName || this.$t('term.framework.selfcheck.rundetail');
      }
      return this.scenarioData.name || this.$t('term.framework.selfcheck.scenario');
    },
    /** 按步骤标识判断是否全部展开，兼容刷新后列表顺序变化。 */
    allExpanded() {
      return this.stepItemList.length > 0 && this.stepItemList.every(item => this.expandedItemIds.includes(item.id));
    },
    stepItemList() {
      return this.isRunMode ? this.runItemList : (this.scenarioData.itemList || []);
    },
    /** 额外显示跳过或中止统计时，前四列各让出一格给执行用户。 */
    metricSpan() {
      return this.isRunMode && this.runData.executorUuid && (this.skippedCount || this.abortedCount) ? 3 : 4;
    },
    totalCount() {
      return this.isRunMode && this.runData.itemCount != null ? this.runData.itemCount : this.stepItemList.length;
    },
    activeCount() {
      return (this.scenarioData.itemList || []).filter(this.isActive).length;
    },
    completedCount() {
      return this.runItemList.filter(isCompletedItem).length;
    },
    skippedCount() {
      return this.runItemList.filter(item => item.status === 'SKIPPED' && isCompletedItem(item)).length;
    },
    abortedCount() {
      return this.runItemList.filter(item => item.status === 'ABORTED' && isCompletedItem(item)).length;
    },
    successCount() {
      if (this.runData.status && !this.isAutoRefreshing && this.runData.successCount != null) {
        return this.runData.successCount;
      }
      return this.runItemList.filter(item => isCompletedItem(item) && isSucceededItem(item)).length;
    },
    failedCount() {
      if (this.runData.status && !this.isAutoRefreshing && this.runData.failedCount != null) {
        return this.runData.failedCount;
      }
      return this.runItemList.filter(item => isCompletedItem(item) && isFailedItem(item)).length;
    },
    refreshFailed() {
      return this.refreshFailures >= 3;
    },
    isAutoRefreshing() {
      return this.isRunMode && (this.runData.status === 'PENDING' || this.runData.status === 'RUNNING');
    },
    isExecuteDisabled() {
      if (this.pendingRun || this.loading || this.executing || this.isAutoRefreshing) {
        return true;
      }
      return this.isRunMode ? !this.runData.scenarioId : this.scenarioData.status !== 'ENABLED';
    },
    countdownText() {
      const second = Math.max(Math.ceil(this.refreshCountdown / 1000), 0);
      return this.$t('term.framework.selfcheck.refreshcountdown', { target: second });
    },
    countdownClockStyle() {
      const ratio = this.refreshInterval > 0 ? 1 - this.refreshCountdown / this.refreshInterval : 0;
      return { '--countdown-progress': `${Math.max(0, Math.min(ratio, 1)) * 100}` };
    }
  },
  watch: {
    pageIdentity() {
      this.loadPage();
    }
  }
};
</script>
