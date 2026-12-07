import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {
    "key": "exposure",
    "label": "曝光时长",
    "type": "number",
    "unit": "s",
    "min": 0,
    "max": 1800,
    "step": 0.1
  },
  {
    "key": "budget",
    "label": "允许拖尾",
    "type": "number",
    "unit": "px",
    "min": 0.1,
    "max": 30,
    "step": 0.1
  }
]

export const scenarios: Scenario[] = [
  {
    "name": "短曝光试拍",
    "description": "原片放大核对星点边缘。",
    "values": {
      "exposure": 1,
      "budget": 1.5
    }
  },
  {
    "name": "长曝光试档",
    "description": "使用十秒档测算全部机位。",
    "values": {
      "exposure": 10,
      "budget": 1.5
    }
  },
  {
    "name": "打印放大档",
    "description": "降低像素预算，保留一秒试拍。",
    "values": {
      "exposure": 1,
      "budget": 0.5
    }
  }
]
