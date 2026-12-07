import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {
    "key": "focal",
    "label": "等效到传感器的实际焦距",
    "type": "number",
    "unit": "mm",
    "min": 2,
    "max": 1600,
    "step": 0.1
  },
  {
    "key": "pitch",
    "label": "原生像元间距",
    "type": "number",
    "unit": "μm",
    "min": 0.5,
    "max": 25,
    "step": 0.1
  },
  {
    "key": "dec",
    "label": "取景中心赤纬",
    "type": "number",
    "unit": "°",
    "min": -90,
    "max": 90,
    "step": 0.1
  }
]

export const seedRecords: Item[] = [
  {
    "id": "101-1",
    "name": "桥头北望",
    "group": "沿河",
    "note": "取景中心靠近北天。",
    "values": {
      "focal": 24,
      "pitch": 4.3,
      "dec": 68
    }
  },
  {
    "id": "101-2",
    "name": "渡口长焦",
    "group": "沿河",
    "note": "准备叠加短曝光。",
    "values": {
      "focal": 85,
      "pitch": 4.4,
      "dec": 28
    }
  },
  {
    "id": "101-3",
    "name": "船棚天井",
    "group": "沿河",
    "note": "压低地平线亮边。",
    "values": {
      "focal": 20,
      "pitch": 5.9,
      "dec": 15
    }
  },
  {
    "id": "101-4",
    "name": "瓦檐广角",
    "group": "内院",
    "note": "保留半幅屋檐。",
    "values": {
      "focal": 14,
      "pitch": 4.35,
      "dec": 7
    }
  },
  {
    "id": "101-5",
    "name": "钟楼中景",
    "group": "内院",
    "note": "以塔尖构图。",
    "values": {
      "focal": 35,
      "pitch": 5.96,
      "dec": 48
    }
  },
  {
    "id": "101-6",
    "name": "北墙标记",
    "group": "内院",
    "note": "以天极附近检验模型。",
    "values": {
      "focal": 50,
      "pitch": 4.3,
      "dec": 90
    }
  }
]
