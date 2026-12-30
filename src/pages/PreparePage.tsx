import React from 'react'
import { PrepareSidebar } from './PrepareSidebar'
import { PrepareToolbar } from './PrepareToolbar'
import { PlateViewport } from '../viewer/PlateViewport'

export const PreparePage: React.FC = () => {
  return (
    <div className="flex h-full w-full overflow-hidden">
      <PrepareSidebar />
      <main className="relative flex-1 overflow-hidden">
        <PrepareToolbar />
        <PlateViewport />
      </main>
    </div>
  )
}
