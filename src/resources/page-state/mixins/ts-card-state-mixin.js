import BaseStateMixin from './base-state-mixin.js';
import {isVisible} from '../state-filter.js';
import {displayText} from '../display-policy.js';
import {visibleText} from '../visible-text.js';

// 只允许展示区域，操作按钮、浮层和图形配置不属于卡片内容。
const sections = {header: 'page.title', body: 'page.content', footer: 'page.summaryinfo'};

export default {
  mixins: [BaseStateMixin],
  // 与表格共享活动层、勾选优先、行数和字节预算。
  nlPageTable: true,
  methods: {
    // 普通分页和滚动分页都以主列表的直接子项为准，排除新增占位卡。
    nlPageGetCards() {
      const list = this.$el.querySelector('.tscard-ul');
      return list ? Array.from(list.children).map(li => li.querySelector(':scope > .tscard-inner')).filter(Boolean) : [];
    },
    // 只读可见插槽文字，凭证、结构化报文和联系方式不进入快照。
    nlPageGetCardText(el, ctx, state) {
      if (!el) return '';
      const text = displayText(visibleText(el, ctx));
      if (/密码|密钥|令牌|口令|\b(?:password|passwd|token|secret|credential|api[_-]?key)\b|\S+@\S+\.\S+|\b1\d{10}\b|[\[{]\s*["']/i.test(text)) return '';
      const chars = Array.from(text);
      if (chars.length > 500) state.truncated = true;
      return chars.slice(0, 500).join('');
    },
    // 仅用原始主键在本地核对选中范围，不序列化卡片对象。
    nlPageGetSelfState(ctx) {
      const config = this.pageState || {};
      if (config.sensitive || config.readable === false || ctx.region.status) return null;
      if (config.loading || this.loading) {
        ctx.region.status = 'loading';
        return null;
      }
      const items = this.list || [];
      const cards = this.nlPageGetCards();
      const selection = this.selectedLi;
      const selected = new Set(Array.isArray(selection) ? selection : []);
      if (typeof selection === 'string' || typeof selection === 'number') selected.add(selection);
      if (cards.length !== items.length || (selected.size && !this.keyName)) {
        ctx.warn('card-list-mismatch');
        ctx.region.status = 'unavailable';
        return null;
      }
      const policy = config.columns === undefined ? ['header'] : config.columns;
      const keys = Object.keys(sections).filter(key => Array.isArray(policy) ? policy.includes(key) : policy?.[key] === true);
      const state = {
        type: 'card', title: this.$t('page.card'), scope: selected.size ? 'selected' : 'currentPage',
        currentPage: this.currentPage, pageSize: this.pageSize, total: Number(this.rowNum) || items.length,
        loadedCount: items.length, selectedCount: selected.size, includedCount: 0, truncated: false,
        columns: keys.map(key => this.$t(sections[key])), rows: []
      };
      const seen = new Set();
      for (const [index, card] of cards.entries()) {
        if (!isVisible(card, ctx.visibility)) continue;
        if (selected.size) {
          const id = items[index][this.keyName];
          if (id == null || !selected.has(id)) continue;
          if (seen.has(id)) {
            ctx.region.status = 'unavailable';
            return null;
          }
          seen.add(id);
        }
        if (state.rows.length >= 50) {
          state.truncated = true;
          continue;
        }
        // 仅正文允许原有表单独立参与，控制区的开关可能直接调用业务接口。
        const body = card.querySelector(':scope > .tscard-body');
        if (body && (config.columns === undefined || keys.includes('body'))) ctx.inTable?.add(body);
        const values = keys.map(key => this.nlPageGetCardText(card.querySelector(':scope > .tscard-' + key), ctx, state));
        if (values.some(Boolean)) state.rows.push({rowNumber: index + 1, values});
      }
      state.includedCount = state.rows.length;
      if (state.includedCount < (selected.size || items.length)) state.truncated = true;
      if (!state.includedCount && selected.size) ctx.region.status = 'staleSelection';
      return keys.length && (state.includedCount || !items.length) ? state : null;
    },
    // 子控件统一交给采集器按正文范围处理。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
