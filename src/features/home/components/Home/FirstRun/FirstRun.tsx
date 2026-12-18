import { FolderPicker } from '../../../../../components/FolderPicker'

/** No folder to scan yet: ask for one. */
export function FirstRun() {
  return (
    <div className="mx-auto mt-16 max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">Where are your repositories?</h1>
      <p className="mt-2 text-ink2">
        Add the folder that holds them. Reef finds every repository in it, up to two levels deep.
      </p>
      <div className="mt-6">
        <FolderPicker big />
      </div>
    </div>
  )
}
