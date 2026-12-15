<template>
  <div>
    <TsContain class="license-container">
      <template v-slot:topRight>
        <div class="action-group">
          <div class="action-item tsfont-refresh" @click="refresh">{{ $t('page.refresh') }}
            <span>
              <Tooltip
                placement="left"
                max-width="1000"
                theme="light"
                transfer
              >
                <b class="tsfont-info-o text-href"></b>
                <div slot="content">
                  <p>{{ $t('term.framework.licenserefresh') }}</p>
                </div>
              </Tooltip>
            </span>
          </div>
        </div>
      </template>
      <template v-slot:content>
        <div v-if="licenseData" class="license-page">
          <div v-if="isUnlicensed" class="license-overview">
            <section class="license-pass unlicensed radius-lg">
              <div class="flex-between">
                <span class="brand"><i class="tsfont-neatlogic" aria-hidden="true"></i> NeatLogic</span>
                <span class="license-status tsfont-lock">{{ $t('term.license.unlicensed') }}</span>
              </div>
              <h2 class="purchaser">{{ $t('term.license.missing') }}</h2>
              <div class="pass-label">{{ $t('term.license.missinghint') }}</div>
            </section>
            <section class="verification bg-op radius-lg">
              <strong>{{ $t('term.license.setup') }}</strong>
              <ol class="setup-steps">
                <li>{{ $t('term.license.generate') }}</li>
                <li>{{ $t('term.license.configure') }}</li>
                <li>{{ $t('term.license.verify') }}</li>
              </ol>
            </section>
          </div>
          <div v-else class="license-overview">
            <section class="license-pass radius-lg">
              <div class="flex-between">
                <span class="brand"><i class="tsfont-neatlogic" aria-hidden="true"></i> NeatLogic</span>
                <span v-if="licenseData.isValid && !licenseData.isExpired && !licenseData.isEnd" class="license-status tsfont-check-o">{{ $t('term.license.valid') }}</span>
                <span v-else class="license-status invalid tsfont-warning-s">{{ $t('page.exception') }}</span>
              </div>
              <div>
                <div class="pass-label">{{ $t('term.license.licensedto') }}</div>
                <h2 class="purchaser">{{ licenseData.purchaser }}</h2>
              </div>
              <div class="dates">
                <div>
                  <div class="pass-label">{{ $t('term.license.expiry') }}</div>
                  <strong>{{ licenseData.expirationDate | formatDate('yyyy-mm-dd') }}</strong>
                </div>
                <div>
                  <div class="pass-label">{{ $t('term.framework.serveceenddate') }}</div>
                  <strong>{{ licenseData.endDate | formatDate('yyyy-mm-dd') }}</strong>
                </div>
              </div>
            </section>
            <section class="verification bg-op radius-lg">
              <strong>{{ $t('term.license.verification') }}</strong>
              <div class="flex-between">
                <span>{{ $t('term.license.term') }}</span>
                <span v-if="licenseData.isExpired" class="tsfont-warning-s text-error">{{ $t('page.licenseexpired') }}</span>
                <span v-else class="tsfont-check-o">{{ $t('term.license.current') }}</span>
              </div>
              <div class="flex-between">
                <span>{{ $t('term.license.serviceterm') }}</span>
                <span v-if="licenseData.isEnd" class="tsfont-warning-s text-error">{{ $t('page.licenseend') }}</span>
                <span v-else class="tsfont-check-o">{{ $t('term.license.inservice') }}</span>
              </div>
              <div class="flex-between">
                <span>{{ $t('term.license.binding') }}</span>
                <span v-if="licenseData.isValid" class="tsfont-check-o">{{ $t('term.license.matched') }}</span>
                <span v-else class="tsfont-warning-s text-error">{{ $t('term.license.mismatch') }}</span>
              </div>
            </section>
          </div>
          <section class="license-connection bg-op radius-lg mt-nm">
            <div class="flex-between mb-sm">
              <strong class="tsfont-db">{{ isUnlicensed ? $t('term.license.currentdburl') : $t('term.license.bounddburl') }}</strong>
              <Button
                v-if="dbUrl"
                type="text"
                size="small"
                @click="$utils.copyText(null, dbUrl)"
              >
                <span class="text-href tsfont-copy">{{ $t('page.copy') }}</span>
              </Button>
            </div>
            <div class="db-url">{{ dbUrl || $t('term.license.nodburl') }}</div>
            <div v-if="!isUnlicensed && !licenseData.isValid" class="text-error mt-sm">{{ $t('page.licensedberror') }}</div>
          </section>
          <section v-if="!isUnlicensed && (licenseData.modulesPolicy || (licenseData.isValid && !licenseData.isEnd))" class="module-sheet mt-lg">
            <div class="module-heading mb-md">
              <i class="tsfont-modules" aria-hidden="true"></i>
              <h3>{{ $t('term.license.modules') }}</h3>
              <span class="module-count">{{ licensedModules.length }}</span>
              <span v-if="$i18n.locale !== 'en'" class="subtitle" lang="en">{{ $t('term.license.modules', 'en') }}</span>
            </div>
            <div v-if="licensedModules.length" class="module-list">
              <article
                v-for="(item, index) in licensedModules"
                :key="item.module || item.id"
                class="module-card bg-op radius-lg"
                :class="{ 'module-error': item.isEnd || item.isInvalidPolicy }"
              >
                <div class="module-title">
                  <span class="module-index">{{ String(index + 1).padStart(2, '0') }}</span>
                  <div>
                    <strong>{{ moduleNames[item.module || item.id] || item.module || item.id }}</strong>
                    <span v-if="moduleNames[item.module || item.id]" class="text-title ml-sm">{{ item.module || item.id }}</span>
                  </div>
                </div>
                <template v-if="licenseData.modulesPolicy">
                  <div v-if="item.isEnd || item.isInvalidPolicy" class="text-error tsfont-warning-s mb-sm">
                    {{ item.isEnd ? $t('page.licenseend') : $t('page.exception') }}
                  </div>
                  <div class="flex-between">
                    <span class="text-title">{{ $t('term.framework.expiredate') }}</span>
                    <span :class="{ 'text-error': item.isExpired }">{{ item.expirationDate ? $utils.getDateByFormat(item.expirationDate, 'yyyy-MM-dd') : '—' }}</span>
                  </div>
                  <div class="flex-between mt-xs">
                    <span class="text-title">{{ $t('term.license.graceperiod') }}</span>
                    <span>{{ item.gracePeriod }}</span>
                  </div>
                  <div class="flex-between mt-xs">
                    <span class="text-title">{{ $t('term.license.isbanmodule') }}</span>
                    <span>{{ item.isBanModule == 1 ? $t('page.yes') : $t('page.no') }}</span>
                  </div>
                  <div v-if="item.policy && item.policy.length" class="module-rules mt-sm pt-sm">
                    <span class="text-title">{{ $t('page.rule') }}</span>
                    <div>
                      <div v-for="(policy, ruleIndex) in item.policy" :key="ruleIndex">{{ policy.text }}</div>
                    </div>
                  </div>
                </template>
              </article>
            </div>
            <NoData v-else></NoData>
          </section>
        </div>
        <Loading v-else-if="loading" :loading-show="true" type="fix"></Loading>
        <NoData v-else :text="$t('page.exception')"></NoData>
      </template>
    </TsContain>
  </div>
</template>
<script>
export default {
  data() {
    return {
      loading: true,
      licenseData: null
    };
  },
  mounted() {
    this.getLicense();
  },
  methods: {
    // 仅查询成功后展示未授权状态，兼容旧接口无许可时返回空值。
    getLicense() {
      this.$api.framework.license.getLicense({ includeUnlicensed: 1 }).then(res => {
        if (res.Status === 'OK') {
          this.licenseData = res.Return || { hasLicense: false };
          if (!this.isUnlicensed) {
            this.licenseData.moduleList = (this.licenseData.moduleList || []).filter(Boolean);
          }
        }
      }).finally(() => {
        this.loading = false;
      });
    },
    // 重新加载服务端许可后刷新许可卡及模块信息。
    refresh() {
      this.$api.framework.license.updateLicenseExpireDate().then(res => {
        if (res.Status == 'OK') {
          this.getLicense();
          this.$Notice.success({ title: this.$t('message.refreshsuccess')});
        }
      });
    }
  },
  computed: {
    // 已有许可即使过期或绑定不匹配，也保留原许可明细。
    isUnlicensed() {
      return this.licenseData && this.licenseData.hasLicense === false;
    },
    // 未授权时复制当前配置原值，已有许可时复制许可中绑定的原值。
    dbUrl() {
      return this.isUnlicensed ? this.licenseData.currentDbUrl : this.licenseData.dbUrl;
    },
    // 旧版许可只展示模块身份，不补造策略信息。
    licensedModules() {
      return this.licenseData.modulesPolicy || this.licenseData.moduleList;
    },
    // 策略只包含模块标识，优先使用本次许可返回的本地化名称。
    moduleNames() {
      const names = Object.create(null);
      this.licenseData.moduleList.forEach(item => {
        if (item.name && item.name !== item.id) {
          names[item.id] = item.name;
        }
      });
      return names;
    }
  }
};
</script>
<style scoped lang="less">
@import (reference) '~@/resources/assets/css/variable.less';

// 内容区沿用当前皮肤的容器底色，切换皮肤时与工具栏保持一致。
.license-container ::v-deep .tscontain-body {
  background-color: @default-background;
}
.theme-dark .license-container ::v-deep .tscontain-body {
  background-color: @dark-background;
}
.license-page {
  container-type: inline-size;
  --accent: @default-primary-color;
  --edge: @default-border;
  --pattern: fade(@default-primary-color, 8%);
  --verified: #08785d;
  --pass-background: linear-gradient(115deg, #f6faff, #dfedff);
  --pass-text: #18365d;
  --pass-label: #496783;
  --pass-pattern: fade(#417cbd, 17%);
  --pass-line: fade(#417cbd, 23%);
  --status-bg: #d0f2e9;
  --invalid-bg: @default-error-bg-color;
  --invalid-text: #a32639;
}
.theme-dark .license-page {
  --accent: @dark-primary-color;
  --edge: @dark-border;
  --pattern: fade(@dark-primary-color, 10%);
  --verified: #65dec7;
  --pass-background: linear-gradient(118deg, #152947, #214977);
  --pass-text: @default-op;
  --pass-label: #bdd4ec;
  --pass-pattern: fade(#9edfff, 28%);
  --pass-line: fade(@default-op, 30%);
  --status-bg: #19495a;
  --invalid-bg: #632e43;
  --invalid-text: #ffd7d7;
}
.license-overview {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: 16px;
}
.license-pass, .verification {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  gap: 14px;
  overflow-wrap: anywhere;
}
// 卡面纹理仅装饰右侧，明亮和护眼模式分别使用对应的前景色。
.license-pass {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 22px 26px;
  background: var(--pass-background);
  color: var(--pass-text);
  border: 1px solid var(--pass-line);
  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    width: 460px;
    height: 250px;
    right: -86px;
    bottom: -50px;
    border-radius: 50%;
    transform: rotate(15deg) skewX(-8deg);
    background: repeating-radial-gradient(ellipse, transparent 0 5px, var(--pass-pattern) 5px 6px);
    mask-image: linear-gradient(to right, transparent, currentColor 25%);
  }
  .brand {
    font: bold 18px Georgia, serif;
  }
  .license-status {
    background: var(--status-bg);
    color: var(--verified);
    border-radius: 16px;
    padding: 4px 10px;
    &.invalid {
      background: var(--invalid-bg);
      color: var(--invalid-text);
    }
  }
  .pass-label {
    color: var(--pass-label);
    font-size: 12px;
    margin-bottom: 4px;
  }
  .purchaser {
    font-size: 22px;
    font-weight: 500;
    letter-spacing: 1px;
  }
}
// 未授权卡使用暖色虚线边框，与正常许可及过期许可区分。
.license-pass.unlicensed {
  --pass-background: linear-gradient(115deg, #fffbf3, @default-warning-bg-color);
  --pass-text: #694413;
  --pass-label: #805c27;
  --pass-line: fade(@default-warning-active-color, 65%);
  --pass-pattern: fade(@default-warning-active-color, 17%);
  --status-bg: fade(@default-warning-color, 24%);
  --verified: #844900;
  border-style: dashed;
  &::before {
    background: repeating-linear-gradient(120deg, transparent 0 9px, var(--pass-pattern) 9px 10px);
    transform: none;
    border-radius: 0;
    width: 48%;
    height: 100%;
    inset: 0 0 auto auto;
  }
}
.theme-dark .license-pass.unlicensed {
  --pass-background: linear-gradient(115deg, #302d2b, #483823);
  --pass-text: #ffe5ae;
  --pass-label: #e6c99c;
  --verified: @dark-warning-hover-color;
  --status-bg: fade(@dark-warning-color, 14%);
}
.setup-steps {
  padding-left: 20px;
  list-style: decimal;
  li {
    list-style: decimal;
    padding-left: 4px;
    &::marker {
      color: var(--accent);
    }
    + li {
      margin-top: 12px;
    }
  }
}
.dates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--pass-line);
  font-variant-numeric: tabular-nums;
  strong {
    font-size: 17px;
    font-weight: 500;
  }
}
.verification {
  padding: 20px;
  .flex-between {
    padding-top: 12px;
    border-top: 1px solid var(--edge);
    gap: 8px;
  }
  .tsfont-check-o {
    color: var(--verified);
  }
}
.verification, .license-connection {
  border: 1px solid var(--edge);
}
.license-connection {
  padding: 14px 20px;
  .tsfont-db::before {
    color: var(--accent);
    margin-right: 6px;
  }
  button {
    flex: none;
  }
}
// 只在视觉上折行，保留许可原文供核对和复制。
.db-url {
  font-family: Menlo, Consolas, monospace;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}
.subtitle {
  color: var(--accent);
  font-size: 12px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}
.module-sheet {
  font-variant-numeric: tabular-nums;
  .module-heading {
    display: flex;
    align-items: center;
    gap: 10px;
    &::after {
      content: '';
      flex: 1;
      height: 1px;
      background: var(--edge);
    }
    i, h3 {
      font-size: 17px;
    }
    h3 {
      letter-spacing: 0.08em;
    }
  }
  .module-count {
    background: var(--pattern);
    padding: 0 9px;
    border-radius: 12px;
  }
  .module-count, .module-index, .tsfont-modules {
    color: var(--accent);
  }
}
.module-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 288px), 1fr));
  gap: 14px;
  overflow-wrap: anywhere;
}
.module-card {
  min-width: 0;
  padding: 0 18px;
  border: 1px solid var(--edge);
  overflow: hidden;
  &.module-error {
    border-color: var(--error-color, @default-error-color);
  }
  .module-title {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 13px 18px;
    margin: 0 -18px;
    position: relative;
    &::after {
      content: '';
      position: absolute;
      inset: 0 0 0 auto;
      width: 100px;
      pointer-events: none;
      background: repeating-radial-gradient(ellipse 110px 85px at 100% 0, transparent 0 5px, var(--pattern) 5px 6px, transparent 6px 7px);
      mask-image: linear-gradient(to right, transparent, currentColor);
    }
    strong {
      font-size: 15px;
    }
    &:not(:last-child) {
      margin-bottom: 12px;
      border-bottom: 1px solid var(--edge);
    }
  }
  .module-index {
    flex: none;
    font: 14px/30px Menlo, Consolas, monospace;
    text-align: center;
    min-width: 32px;
    border-radius: 50%;
    border: 1px solid var(--edge);
    background: var(--pattern);
  }
  > div:last-child:not(.module-title) {
    margin-bottom: 14px;
  }
  .module-rules {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px dashed var(--edge);
    > span {
      flex: none;
    }
  }
}
@container (max-width: 680px) {
  .module-heading .subtitle {
    display: none;
  }
  .license-overview {
    grid-template-columns: minmax(0, 1fr);
  }
  .license-pass {
    padding: 18px;
    gap: 20px;
  }
}
</style>
