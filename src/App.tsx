import React, { useEffect } from 'react'
import { TopBar } from './components/TopBar'
import { Mascot } from './components/Mascot'
import { PrinterManagerModal } from './components/PrinterManagerModal'
import { HomePage } from './pages/HomePage'
import { PreparePage } from './pages/PreparePage'
import { ProjectPage } from './pages/ProjectPage'
import { DevicePage } from './pages/DevicePage'
import { CalibrationPage } from './pages/CalibrationPage'
import { GcodePreview } from './viewer/GcodePreview'
import { useSlicerStore } from './store/useSlicerStore'

export const App: React.FC = () => {
  const activeTab = useSlicerStore((s) => s.activeTab)
  const theme = useSlicerStore((s) => s.theme)
  const initApp = useSlicerStore((s) => s.initApp)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    initApp()
  }, [initApp])

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#FFF5F8]">
      <TopBar />
      <div className="relative flex-1 overflow-hidden">
        {activeTab === 'home' && <HomePage />}
        {activeTab === 'prepare' && <PreparePage />}
        {activeTab === 'preview' && <GcodePreview />}
        {activeTab === 'device' && <DevicePage />}
        {activeTab === 'project' && <ProjectPage />}
        {activeTab === 'calibration' && <CalibrationPage />}
      </div>
      <Mascot />
      <PrinterManagerModal />
    </div>
  )
}
