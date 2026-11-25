export interface AttrPreset {
  id: string
  name: string
  value: string
  desc: string
}

/** JDBC attribute presets (values agreed in the planning doc). */
export const JDBC_PRESETS: AttrPreset[] = [
  { id: 'isInput', name: 'isInput', value: 'true', desc: '프로시저 입력 파라미터' },
  { id: 'isOutput', name: 'isOutput', value: 'true', desc: '프로시저 출력 파라미터' },
  { id: 'hasQuot', name: 'hasQuot', value: 'No', desc: '값을 따옴표 없이 전달' },
]
