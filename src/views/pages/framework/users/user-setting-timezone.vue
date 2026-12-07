<template>
  <div class="timezone-settings bg-op border-base radius-sm padding-md" :aria-busy="saving">
    <div class="timezone-field">
      <span>{{ $t('term.framework.personalization.currenttimezone') }}</span>
      <output>{{ activeTimezoneLabel }}</output>
      <span id="personal-timezone-label">{{ $t('term.framework.personalization.timezone') }}</span>
      <TsFormSelect
        :value="selectedTimezone"
        :dataList="timezoneOptions"
        :disabled="saving"
        :isChangeWrite="false"
        :filterName="['label', 'searchText']"
        textName="label"
        preIcon="tsfont-search"
        search
        transfer
        aria-labelledby="personal-timezone-label"
        @on-change="selectTimezone"
        @on-open-change="onTimezoneOpen"
      />
      <div class="timezone-hint text-grey">{{ $t('term.framework.personalization.timezonehint') }}</div>
      <div v-if="runtimeUnavailable" class="timezone-hint text-warning" role="status">{{ $t('term.framework.personalization.timezoneunavailable') }}</div>
    </div>
    <div class="timezone-preview border-base-top" aria-live="polite">
      <h3>{{ $t('term.framework.personalization.timepreview') }}</h3>
      <div class="timezone-comparison">
        <div>
          <div class="text-grey">{{ $t('page.currenttime') }}</div>
          <strong>{{ formatPreview(activeOffset) }}</strong>
        </div>
        <i class="tsfont-arrow-right text-grey" aria-hidden="true"></i>
        <div>
          <div class="text-grey">{{ $t('term.framework.personalization.selectedtimezone') }}<span v-if="selectedOffset"> · UTC{{ selectedOffset }}</span></div>
          <strong class="text-primary">{{ formatPreview(selectedOffset) }}</strong>
        </div>
      </div>
    </div>
    <div class="timezone-actions border-base-top">
      <span class="text-grey" role="status">{{ dirty ? $t('term.framework.personalization.unsavedchanges') : '' }}</span>
      <Button
        type="primary"
        :loading="saving"
        :disabled="saving || !userUuid || !dirty"
        @click="saveTimezone"
      >{{ $t('page.save') }}</Button>
    </div>
  </div>
</template>

<script>
import {
  applySavedTimezone, getAccountTimezoneState, getTimezoneCookie, getTimezoneCredential, getTimezoneOffset
} from '@/resources/assets/js/userTimezone';

import { getBrowserTimezone } from '@/resources/assets/js/timezoneRuntime';
import { getTimezoneRule, timezoneNames } from '@/resources/assets/js/timezoneRules';
import cityNamesZh from '@/resources/assets/js/timezoneCityNames.zh';

const browserTimezoneOption = 'browser';

export default {
  name: 'UserSettingTimezone',
  components: {
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect.vue')
  },
  props: {
    active: {type: Boolean, default: true}
  },
  // 分别保存生效偏移、已保存城市和未保存选择。
  data() {
    return {
      activeOffset: '',
      savedSelection: null,
      draftTimezone: undefined,
      previewTime: Date.now(),
      optionTime: Date.now(),
      runtimeUnavailable: false,
      saving: false
    };
  },
  // 浏览器切回当前页面时刷新回显，避免轮询 Cookie。
  mounted() {
    window.addEventListener('focus', this.refreshTimezone);
  },
  // 面板销毁后停止读取页面状态。
  beforeDestroy() {
    window.removeEventListener('focus', this.refreshTimezone);
  },
  methods: {
    // 切换面板或回到窗口时只读取生效偏移和账号缓存，保留未保存的草稿。
    refreshTimezone() {
      if (!this.active || this.saving || !this.userUuid) return;
      const {selection, runtimeUnavailable} = getAccountTimezoneState(this.userUuid);
      this.activeOffset = getTimezoneCookie();
      this.savedSelection = selection;
      this.runtimeUnavailable = runtimeUnavailable;
      this.previewTime = Date.now();
    },
    // 展开下拉框时读一次当前状态，兼容页面保持打开期间的 Cookie 变化。
    onTimezoneOpen(open) {
      if (open) {
        this.refreshTimezone();
        this.optionTime = this.previewTime;
      }
    },
    // 中文城市名称来自 CLDR，未收录的地区保留其时区标识。
    getTimezoneName(timezone) {
      if (/^zh(?:[-_]|$)/i.test(this.$i18n.locale)) return cityNamesZh[timezone] || timezone;
      return timezone.split('/').pop().replace(/_/g, ' ');
    },
    // 在任一界面语言下都可按本地化城市、英文城市、IANA 标识和 UTC 偏移查找。
    getTimezoneOption(timezone, offset) {
      const name = this.getTimezoneName(timezone);
      const label = `${name} (UTC${offset})`;
      const searchText = [cityNamesZh[timezone], timezone.replace(/_/g, ' '), offset].join(' ');
      return {value: timezone, label: name === timezone ? label : `${label} · ${timezone}`, searchText};
    },
    // 并排显示同一时刻在两个固定偏移下的时间，带日期以便确认跨天。
    formatPreview(offset) {
      if (!offset) {
        return '—';
      }
      const [hours, minutes] = offset.slice(1).split(':').map(Number);
      const offsetMinutes = (offset[0] === '-' ? -1 : 1) * (hours * 60 + minutes);
      return new Intl.DateTimeFormat(this.$i18n.locale, {
        timeZone: 'UTC', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).format(this.previewTime + offsetMinutes * 60000);
    },
    // 清空和「使用浏览器时区」都记作显式选择，保存前只更新预览。
    selectTimezone(value) {
      if (value && value === this.activeOffset) {
        this.draftTimezone = undefined;
      } else {
        this.draftTimezone = !value || value === browserTimezoneOption ? null : value;
      }
      this.previewTime = Date.now();
    },
    // 服务端按会话保存当前账号的城市，空字符串显式表示改用各浏览器自身的时区。
    async saveTimezone() {
      if (this.saving || !this.userUuid || !this.dirty) {
        return;
      }
      const uuid = this.userUuid;
      const credential = getTimezoneCredential();
      const timezone = this.draftTimezone;
      const offset = getTimezoneOffset(timezone);
      if (!offset) {
        return;
      }
      this.saving = true;
      try {
        const data = timezone === null ? {type: 'timezone', timezone: ''} : {type: 'timezone', timezone, offset};
        const res = await this.$api.framework.user.saveUserSetting(data);
        if (uuid !== this.userUuid || credential !== getTimezoneCredential()) {
          return;
        }
        if (res?.Status !== 'OK') {
          this.$Message.error(this.$t('message.savefailed'));
          return;
        }
        this.savedSelection = applySavedTimezone(uuid, timezone);
        this.activeOffset = getTimezoneCookie();
        this.draftTimezone = undefined;
        this.$Message.success(this.$t('message.savesuccess'));
      } catch (error) {
        // 保存失败保留草稿，日志不包含账号凭据。
        console.error('账号时区保存失败', error?.name);
        this.$Message.error(this.$t('message.savefailed'));
      } finally {
        this.saving = false;
        if (uuid !== this.userUuid) {
          this.refreshTimezone();
        }
      }
    }
  },
  computed: {
    // 用已载入的账号标识隔离浏览器中的城市记录。
    userUuid() {
      return this.$store.state.userInfo?.uuid;
    },
    // 明确区分账号选择的地区和当前页面实际使用的浏览器时区。
    activeTimezoneLabel() {
      if (!this.activeOffset) return '—';
      const offset = 'UTC' + this.activeOffset;
      if (this.savedSelection?.timezone && !this.runtimeUnavailable) {
        return `${this.getTimezoneName(this.savedSelection.timezone)} (${offset})`;
      }
      if (this.savedSelection?.timezone === null || this.runtimeUnavailable) {
        const browser = getTimezoneRule(getBrowserTimezone())?.name;
        const description = browser ? `${this.getTimezoneName(browser)} · ${offset}` : offset;
        return `${this.$t('term.framework.personalization.usebrowsertimezone')} (${description})`;
      }
      return offset;
    },
    // 优先展示草稿或已保存的城市，只有偏移的历史值按实际偏移回显。
    selectedTimezone() {
      if (this.draftTimezone !== undefined) {
        return this.draftTimezone ?? browserTimezoneOption;
      }
      return this.savedSelection ? this.savedSelection.timezone ?? browserTimezoneOption : this.activeOffset;
    },
    // 预览使用同一个参考时刻计算两侧，已保存地区也按当天规则计算。
    selectedOffset() {
      return this.draftTimezone === undefined
        ? (this.savedSelection?.timezone ? getTimezoneOffset(this.savedSelection.timezone, this.previewTime) : this.activeOffset)
        : getTimezoneOffset(this.draftTimezone, this.previewTime);
    },
    // 即使偏移相同，切换城市或显式清空也需要保存选择。
    dirty() {
      return Boolean(this.selectedOffset && this.draftTimezone !== undefined && this.draftTimezone !== this.savedSelection?.timezone);
    },
    // 缓存城市列表，刷新 Cookie 时只更新少量关联选项。
    regionOptions() {
      const browserTimezone = getTimezoneRule(getBrowserTimezone())?.name;
      return Array.from(new Set(['UTC', browserTimezone, ...timezoneNames])).filter(Boolean)
        .map(timezone => this.getTimezoneOption(timezone, getTimezoneOffset(timezone, this.optionTime)));
    },
    // 固定偏移只用于兼容历史回显，浏览器和已保存城市有各自的选项。
    timezoneOptions() {
      const options = [{value: browserTimezoneOption, label: this.$t('term.framework.personalization.usebrowsertimezone')}];
      if (this.savedSelection?.timezone) {
        const {timezone} = this.savedSelection;
        options.push(this.getTimezoneOption(timezone, getTimezoneOffset(timezone, this.optionTime)));
        return options.concat(this.regionOptions.filter(option => option.value !== timezone));
      }
      if (!this.savedSelection && this.activeOffset) {
        options.push({value: this.activeOffset, label: 'UTC' + this.activeOffset});
      }
      return options.concat(this.regionOptions);
    }
  },
  watch: {
    // 切回设置时区时重新读取，保留其他分类切换期间的草稿。
    active: {
      immediate: true,
      handler(active) {
        if (active) {
          this.refreshTimezone();
        }
      }
    },
    // 账号变化时丢弃原账号草稿，再读取新账号的选择。
    userUuid() {
      this.savedSelection = null;
      this.activeOffset = '';
      this.runtimeUnavailable = false;
      this.draftTimezone = undefined;
      this.refreshTimezone();
    }
  }
};
</script>

<style lang="less" scoped>
.timezone-settings {
  max-width: 560px;
}
.timezone-field {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 16px;
  align-items: center;
}
.timezone-hint {
  grid-column: 2;
}
.timezone-preview {
  margin-top: 16px;
  padding: 16px 0;

  h3 {
    margin-bottom: 12px;
  }
}
.timezone-comparison {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;

  strong {
    font-size: 20px;
    font-variant-numeric: tabular-nums;
  }
}
.timezone-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 12px;
}
</style>
