<template>
  <div class="node-code bg-dark-grey padding radius-lg" :class="{'fill-height': fillHeight}">
    <div v-if="retryLog" role="alert">
      <span class="text-error">{{ retryLog.message }}</span>
      <Button type="text" :loading="isLoading" @click="getContent(retryLog.direction, retryLog.logPos)">{{ $t('page.retry') }}</Button>
    </div>
    <div
      ref="viewport"
      class="codeContain"
      @scroll="onScroll"
      @wheel.passive="lockScroll"
      @mouseup="$emit('selection', $refs.codeContent)"
    >
      <!-- 首屏和上翻时显示加载动画，空页轮询期间保留静态提示。 -->
      <div
        v-if="loadingHistory || (!complete && !retryLog && !logContentList.length)"
        class="isLoading text-default tips"
        :class="{'history-loading': loadingHistory}"
      >
        <Icon
          v-if="loadingHistory || !logData"
          type="ios-loading"
          size="18"
          class="loading"
        ></Icon>
        <Icon v-else type="ios-time-outline" size="18"></Icon>
        {{ $t('page.loading') }}
      </div>
      <div ref="codeContent">
        <LogRow
          v-for="(log, index) in logContentList"
          :key="index"
          :log="log"
          :htmlContent="htmlContent"
        ></LogRow>
        <slot name="tail" :data="logData"></slot>
      </div>
    </div>
    <div class="btn-div action-group bg-dark-grey">
      <span :class="isAutoScroll ? 'tsfont-unlock' : 'tsfont-lock'" class="action-item" @click="toggleAutoScroll">{{ isAutoScroll ? $t('page.automaticscrolling') : $t('page.lockscreen') }}</span>
      <span class="action-item tsfont-copy" @click="onCopy">{{ $t('page.copy') }}</span>
      <slot name="tools"></slot>
    </div>
    <slot name="status" :complete="complete">
      <NoData v-if="complete && !logContentList.length && !retryLog" class="empty-log"></NoData>
    </slot>
    <slot></slot>
  </div>
</template>

<script>
import LogRow from './log-row.vue';

// 只消费日志页协议；请求归属、交互动作和页面尺寸由调用方决定。
export default {
  components: { LogRow },
  props: {
    loadLog: { type: Function, required: true },
    htmlContent: Boolean,
    fillHeight: Boolean,
    pending: Boolean,
    locationId: String,
    encoding: String,
    refreshInterval: Number,
    terminalReads: { type: Number, default: 0 }
  },
  data() {
    return {
      logContentList: [],
      logData: null,
      startPos: Number.MAX_VALUE,
      endPos: 0,
      timer: null,
      isLoading: false,
      loadingHistory: false,
      retryLog: null,
      isAutoScroll: true,
      refreshQueued: false,
      historyQueued: false,
      restartQueued: false,
      remainingReads: this.terminalReads
    };
  },
  mounted() {
    // 交互控件异步挂载时，只有自动滚屏开启才跟随内容高度变化。
    if (typeof ResizeObserver !== 'undefined') {
      this.contentObserver = new ResizeObserver(() => {
        if (this.isAutoScroll && !this.loadingHistory) this.scrollToBottom();
      });
      this.contentObserver.observe(this.$refs.codeContent);
    }
    this.getContent();
  },
  beforeDestroy() {
    this.contentObserver?.disconnect();
    clearTimeout(this.timer);
    this.timer = null;
  },
  methods: {
    // 新一轮读取从末尾窗口开始，切换编码时保留等待输入的数据和滚动锁定。
    restart(keepInteraction) {
      this.logContentList = [];
      if (!keepInteraction) this.logData = null;
      this.startPos = Number.MAX_VALUE;
      this.endPos = 0;
      this.retryLog = null;
      this.historyQueued = false;
      this.refreshQueued = false;
      this.remainingReads = this.terminalReads;
      clearTimeout(this.timer);
      this.timer = null;
      if (this.isLoading) this.restartQueued = true;
      else this.getContent();
    },
    // 所有方向串行读取，只有向下读到末尾才会结束轮询。
    async getContent(direction = 'down', logPos = -1) {
      if (this._isDestroyed) return;
      if (this.isLoading) {
        if (direction === 'up' && !this.loadingHistory) this.historyQueued = true;
        return;
      }
      clearTimeout(this.timer);
      this.timer = null;
      if (this.pending) {
        this.timer = setTimeout(() => this.getContent(), 2000);
        return;
      }

      this.loadingHistory = direction === 'up';
      this.isLoading = true;
      const viewport = this.$refs.viewport;
      // 上翻前记住首行在滚动容器内的位置。
      const firstRow = this.loadingHistory && this.$refs.codeContent?.firstElementChild;
      const offset = firstRow ? firstRow.getBoundingClientRect().top - viewport.getBoundingClientRect().top : null;
      try {
        let page;
        try {
          const response = await this.loadLog({ direction, logPos });
          page = response.Return;
        } catch (error) {
          // 只对读取失败重试，避免已追加的页再次写入。
          if (!this._isDestroyed && !this.restartQueued) {
            const message = error?.response?.data?.Message || error?.Message || error?.message || this.$t('page.loadingfailed');
            this.retryLog = {direction, logPos, message};
          }
          return;
        }
        if (this._isDestroyed || this.restartQueued) return;
        const lines = page.lineList || [];
        if (this.retryLog?.direction === direction) this.retryLog = null;
        // 作业状态先于文件返回时，响应可能只有状态，没有文件游标。
        if (page.startPos != null) this.startPos = Math.min(this.startPos, page.startPos);
        if (page.endPos != null) this.endPos = Math.max(this.endPos, page.endPos);
        if (this.loadingHistory) {
          this.logContentList = lines.concat(this.logContentList);
        } else {
          this.logData = page;
          for (const line of lines) this.logContentList.push(line);
        }

        if (direction === 'down') {
          if (this.logData.isRefresh === 1) this.remainingReads = this.terminalReads;
          if (!this.scheduleRead(lines.length)) this.$emit('finished');
        }

        this.loadingHistory = false;
        await this.$nextTick();
        if (this._isDestroyed || !viewport) return;
        if (direction === 'up' && lines.length && Number.isFinite(offset)) {
          const row = this.$refs.codeContent.children[lines.length];
          if (row) viewport.scrollTop += row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - offset;
        } else if (direction === 'down' && lines.length && this.isAutoScroll) {
          // 空轮询不触发滚动，异步交互控件的高度变化由 ResizeObserver 处理。
          this.scrollToBottom();
        }
      } finally {
        this.loadingHistory = false;
        this.isLoading = false;
        if (this.restartQueued && !this._isDestroyed) {
          this.restartQueued = false;
          this.getContent();
        } else if (!this._isDestroyed && this.historyQueued && this.startPos > 0 && this.startPos !== Number.MAX_VALUE) {
          this.historyQueued = false;
          this.getContent('up', this.startPos);
        } else if (!this._isDestroyed && this.refreshQueued) {
          this.historyQueued = false;
          this.refreshQueued = false;
          this.refresh();
        } else {
          this.historyQueued = false;
          // 上翻失败时仍按上次向下读取的状态安排实时刷新。
          if (direction === 'up' && !this._isDestroyed) this.scheduleRead(0);
        }
      }
    },
    // 交互成功时，即使当前有读取请求，也在它完成后用最新游标再读一次。
    refresh() {
      clearTimeout(this.timer);
      if (this.isLoading) {
        this.refreshQueued = true;
      } else {
        this.getContent('down', this.endPos);
      }
    },
    // 下读始终使用最新的文件末尾游标。
    scheduleRead(count) {
      if (this.logData?.isRefresh === 1) {
        this.timer = setTimeout(() => this.getContent('down', this.endPos), this.refreshInterval || this.calcIntervalTime(count));
      } else if (this.remainingReads > 0) {
        this.timer = setTimeout(() => {
          this.remainingReads--;
          return this.getContent('down', this.endPos);
        }, 2000);
      }
      return this.timer !== null;
    },
    // 沿用作业按行数计算的刷新间隔，范围为一至五秒。
    calcIntervalTime(count) {
      return Math.min(5000, 1000 + Math.ceil(count / 10) * 500);
    },
    // 离开末尾后保留阅读位置，到达文件窗口顶部时读取上一页。
    onScroll() {
      this.$emit('scroll');
      const viewport = this.$refs.viewport;
      const motion = this.autoScrollMotion;
      if (motion) {
        // 平滑滚动会产生多次 scroll 事件，向上移动则交回给用户。
        if (viewport.scrollTop >= motion.lastTop) {
          motion.lastTop = viewport.scrollTop;
          if (viewport.scrollTop + 1 >= Math.min(motion.target, viewport.scrollHeight - viewport.clientHeight)) {
            this.autoScrollMotion = null;
          }
          return;
        }
        this.lockScroll();
      }
      if (viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 1) this.isAutoScroll = false;
      if (viewport.scrollTop <= 0 && this.startPos !== Number.MAX_VALUE && this.startPos > 0 && !this.retryLog) {
        this.getContent('up', this.startPos);
      }
    },
    // 锁屏时停在当前位置，解锁后跟随末尾。
    toggleAutoScroll() {
      if (this.isAutoScroll) {
        this.lockScroll();
      } else {
        this.isAutoScroll = true;
        this.scrollToBottom();
      }
    },
    // 滚轮、反向拖动和手动锁屏都可以打断正在进行的自动动画。
    lockScroll() {
      this.isAutoScroll = false;
      if (this.autoScrollMotion) {
        this.autoScrollMotion = null;
        const viewport = this.$refs.viewport;
        viewport.scrollTo({top: viewport.scrollTop, behavior: 'instant'});
      }
    },
    // 高度监听与日志页渲染可能得到同一目标，只启动一次动画。
    scrollToBottom() {
      const viewport = this.$refs.viewport;
      if (!viewport) return;
      const target = viewport.scrollHeight - viewport.clientHeight;
      if (target - viewport.scrollTop <= 1 || this.autoScrollMotion?.target === target) return;
      this.autoScrollMotion = {target, lastTop: viewport.scrollTop};
      viewport.scrollTo({top: target, behavior: 'smooth'});
    },
    // 富文本复制可见内容，纯文本保留每行的时间和正文。
    onCopy() {
      const text = this.htmlContent ? this.$refs.codeContent.innerText.trim()
        : this.logContentList.map(line => line.time + ' ' + line.content).join('\n');
      this.$utils.copyText(null, text);
    },
    // 选区边界有文字交集才纳入对应整行，忽略拖选到下一行开头但未选中该行文字的情况。
    getSelectedLogs(range) {
      const elements = this.$refs.codeContent.children;
      const rowRange = range.cloneRange();
      const containsSelectedText = element => {
        if (!range.intersectsNode(element)) return false;
        rowRange.selectNodeContents(element);
        if (range.compareBoundaryPoints(Range.START_TO_START, rowRange) > 0) {
          rowRange.setStart(range.startContainer, range.startOffset);
        }
        if (range.compareBoundaryPoints(Range.END_TO_END, rowRange) < 0) {
          rowRange.setEnd(range.endContainer, range.endOffset);
        }
        return rowRange.toString().length > 0;
      };
      let firstIndex = 0;
      let lastIndex = this.logContentList.length - 1;
      while (firstIndex <= lastIndex && !containsSelectedText(elements[firstIndex])) firstIndex++;
      if (firstIndex > lastIndex) return null;
      while (lastIndex > firstIndex && !containsSelectedText(elements[lastIndex])) lastIndex--;

      const selectedLogRows = this.logContentList.slice(firstIndex, lastIndex + 1);
      // 富文本正文取实际渲染的文字，保持与日志预览一致并避免将 HTML 标签传给分析接口。
      const selectedLog = selectedLogRows.map((log, index) => {
        const content = elements[firstIndex + index].lastElementChild.innerText;
        return log.time ? `${log.time} ${content}` : content;
      }).join('\n');
      return { firstIndex, lastIndex, selectedLogRows, selectedLog };
    }
  },
  computed: {
    complete() {
      return this.logData?.isRefresh === 0;
    }
  },
  watch: {
    encoding() {
      this.restart(true);
    },
    pending(value) {
      if (value) this.restart(false);
    },
    locationId(value) {
      if (value) {
        this.lockScroll();
        this.$utils.jumpTo('.content_' + value, 'smooth', this.$refs.codeContent, 'start');
      } else {
        this.isAutoScroll = true;
      }
    }
  }
};
</script>

<style lang="less" scoped>
.codeContain {
  white-space: pre-wrap;
  word-break: break-all;
  height: 100%;
  max-height: var(--log-max-height, none);
  overflow: auto;
}
.node-code {
  position: relative;
  &:hover .btn-div { opacity: 1; }
  .btn-div {
    position: absolute;
    z-index: 10;
    top: 16px;
    right: 0;
    opacity: 0;
    text-align: right;
    padding: 0 16px;
  }
  .isLoading {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 26px;
    white-space: normal;
    opacity: 0.8;
  }
  .history-loading {
    position: absolute;
    top: 16px;
    left: 0;
    right: 0;
    pointer-events: none;
  }
}
// 工单日志的外框由右侧面板定高，翻页和滚屏仅使用内部视口。
.fill-height {
  display: flex;
  flex-direction: column;
  .codeContain {
    flex: 1 1 0;
    height: auto;
    min-height: 0;
    max-height: none;
  }
  .empty-log {
    position: absolute;
    top: 50%;
    inset-inline: 0;
    transform: translateY(-50%);
    pointer-events: none;
  }
}
</style>
