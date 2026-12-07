import commonApi from '@/resources/api/common/index.js';
import http from '@/resources/api/http';
import { getTimezoneCredential, initializeAccountTimezone } from '@/resources/assets/js/userTimezone';

// 业务页拿到 UUID 后先完成时区初始化，再继续加载依赖当前账号的数据。
export async function getCurrentPageUser() {
  const credential = getTimezoneCredential();
  const res = await commonApi.getCurrentUser();
  if (res?.Status === 'OK' && res.Return?.uuid) {
    try {
      await initializeAccountTimezone(res.Return, credential, http);
    } catch (error) {
      // 时区初始化失败时继续返回原账号信息，日志不包含凭据。
      console.error('当前账号时区初始化失败', error?.name);
    }
  }
  return res;
}

// action提交的是mutation，而不是直接变更state。
// action可以包含任意异步操作，同步操作宜放在mutaion中。
// action函数的返回值会自动包裹在promise.resolve()里。

const Actions = {
  //从后台获取用户信息并保存在VUEX中
  async getUserInfo({ commit }) {
    const res = await getCurrentPageUser();
    commit('setUserInfo', res && res.Return ? res.Return : {});
    return res;
  },
  // 设置定时器
  setTimer({ commit, state }, interval = 1000) {
    state.timer = setInterval(() => {
      commit('setNowTime');
    }, interval);
    return state.timer;
  }
};

export default Actions;
