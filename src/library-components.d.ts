// 全局注册的 Element Plus 外观组件，供模板类型检查使用。
import type { DefineComponent } from 'vue'

declare module 'vue' {
  export interface GlobalComponents {
    AppButton: DefineComponent<{ primary?: boolean; type?: 'button' | 'submit'; disabled?: boolean }>
    StatusPill: DefineComponent<{ tone?: 'good' | 'warn' | 'neutral' }>
  }
}

export {}
