import { StateCard, statePresets, type StatePreset } from '../components/states/StateCard'

/** Dev-only preview of every state card (mounted at /dev/states in development builds only). */
export default function StatesGallery() {
  return (
    <main className="p-10">
      <h1 className="text-[32px] leading-[48px] font-bold text-ink">A clear next step, in every state</h1>
      <p className="text-[15px] leading-[23px] text-muted">Product behavior · Status messages · Recovery actions</p>
      <div className="mt-[34px] grid grid-cols-3 gap-x-[26px] gap-y-6">
        {(Object.keys(statePresets) as StatePreset[]).map((preset) => (
          <StateCard key={preset} preset={preset} />
        ))}
      </div>
    </main>
  )
}
