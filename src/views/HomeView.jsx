import React, { useState } from 'react';
import { Car, Sun, Moon, Calendar, Info, Layers, Radio, MapPin, ArrowRight, User, Map as MapIcon, Database, Activity, Bug, Code, Gauge, Monitor, Network, Music, ChevronDown, X, Camera, CameraIcon, FileText, Smartphone, QrCode } from 'lucide-react';
import { FIELD_LABELS } from '../constants/labels.js';
import { ARCHITECTURES, IVI_MODULES, COMM_MODULES } from '../constants.js';
import { decodeModelYearFromVin, decodeVinFromRules } from '../utils/vinDecoder.js';
import VinScanner from '../components/VinScanner.jsx';
import { GuideButton } from '../components/CommandGuide.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import { useTheme } from '../hooks/useTheme.js';
import ImageLightbox from '../components/ImageLightbox.jsx';

export default function HomeView({
  vehicleModel, setVehicleModel,
  modelYear, setModelYear,
  vin, setVin,
  productionStage, setProductionStage,
  testEnv, setTestEnv,
  tester, setTester,
  mileage, setMileage,
  remarks, setRemarks,
  vinRules,
  address, setAddress,
  architecture, setArchitecture,
  iviModule, setIviModule,
  commModule, setCommModule,
  iosVersion, setIosVersion,
  androidVersion, setAndroidVersion,
  envPhotos, setEnvPhotos,
  handleAddMedia,
  setToast,
  setView,
  resetAllFields,
  setHistorySessions,
  API_BASE,
  onOpenQrModal,
}) {
  const { theme, toggleTheme } = useTheme();
  const [lightbox, setLightbox] = useState(null);
  return (
    <>
      {lightbox && (
        <ImageLightbox
          images={lightbox.images}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onChange={(i) => setLightbox(prev => ({ ...prev, index: i }))}
        />
      )}
      <div className="min-h-screen bg-slate-50 dark:bg-[#0f1523] text-slate-800 dark:text-slate-100 flex flex-col font-sans p-4 sm:p-8 overflow-y-auto selection:bg-blue-500">
        <header className="mb-8 flex justify-between items-center animate-in fade-in slide-in-from-top duration-500">
          <div>
            <div className="relative inline-block pb-[4px] w-fit overflow-hidden">
              <h1 className="text-3xl sm:text-4xl font-black italic tracking-tighter uppercase whitespace-nowrap relative z-10 px-[4px]">
                {['V', 'E', 'H', 'I', 'C', 'L', 'E'].map((char, i) => (
                  <span key={`v-${i}`} className="animate-cyber-letter text-slate-900 dark:text-white" style={{ animationDelay: `${i * 0.05}s` }}>{char}</span>
                ))}
                <span className="inline-block relative pr-2 pb-1 top-[2px] text-[1.25em] ml-[0.3em]">
                  {['L', 'A', 'B'].map((char, i) => (
                    <span key={`l-${i}`} className="animate-cyber-letter bg-gradient-to-r from-[#38bdf8] to-[#818cf8] bg-clip-text text-transparent pr-[0.3em] -mr-[0.3em] pb-[0.2em] -mb-[0.2em]" style={{ animationDelay: `${(7 + i) * 0.05}s` }}>{char}</span>
                  ))}
                </span>
              </h1>
              <div className="scanline-overlay rounded-[4px]"></div>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest mt-0.5 ml-[6px] bg-gradient-to-r from-[#38bdf8] to-[#818cf8] bg-clip-text text-transparent">{FIELD_LABELS.validationTest}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenQrModal}
              title="微信扫一扫访问 / 手机端录入"
              className="h-12 px-3.5 bg-white dark:bg-[#1e293b] rounded-2xl flex items-center gap-2 border border-slate-200 dark:border-[#334155] shadow-sm dark:shadow-none hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 text-slate-700 dark:text-slate-200 transition-all active:scale-95 group"
            >
              <div className="w-7 h-7 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                <QrCode size={18} strokeWidth={2} />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 hidden sm:inline">微信扫码</span>
            </button>
            <button onClick={toggleTheme} className="w-12 h-12 bg-white dark:bg-[#1e293b] rounded-2xl flex items-center justify-center border border-slate-200 dark:border-[#334155] shadow-sm dark:shadow-none transition-colors active:scale-95">
              {theme === 'dark' ? <Sun className="text-amber-500" size={26} strokeWidth={1.5} /> : <Moon className="text-slate-600" size={26} strokeWidth={1.5} />}
            </button>
          </div>
        </header>

        {/* Scrolling Form Container */}
        <div className="px-0 pt-[4px] space-y-[8px] w-full max-w-lg mx-auto pb-[120px]">


          {/* Row 1: VIN */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all">
            <div className="flex items-center gap-[14px] shrink-0">
              <Car size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">VIN</span>
            </div>
            <input
              type="text"
              aria-label="VIN"
              value={vin}
              onChange={(e) => {
                const rawVal = e.target.value;
                setVin(rawVal); // Store exactly as typed to prevent iOS repeating letter bug
                
                // Decode on the fly using a cleaned version
                const cleanVal = rawVal.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 17);
                const decoded = decodeVinFromRules(cleanVal, vinRules);
                if (decoded) {
                  if (decoded.program_cd)    setVehicleModel(decoded.program_cd);
                  if (decoded.veh_manuf_year) setModelYear(String(decoded.veh_manuf_year).slice(-2));
                } else {
                  const yr = decodeModelYearFromVin(cleanVal);
                  if (yr) setModelYear(yr);
                }
              }}
              onBlur={(e) => {
                // Formally clean and enforce formatting when user finishes typing
                setVin(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 17));
              }}
              placeholder=""
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck="false"
              className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 tracking-tight placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal uppercase"
            />
            <VinScanner onApply={value => {
              const rule = decodeVinFromRules(value, vinRules);
              setVin(value);
              setVehicleModel(rule?.program_cd || '');
              setModelYear(rule?.veh_manuf_year ? String(rule.veh_manuf_year).slice(-2) : decodeModelYearFromVin(value) || '');
            }} />
          </div>

          <div className="flex justify-end"><GuideButton home /></div>

          {/* Group 1: 生产年份 & 工程代码 */}
          <div className="flex gap-[8px] w-full">
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Calendar size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">生产年份</span>
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={modelYear}
                onChange={(e) => setModelYear(e.target.value.replace(/[。．]/g, '.').replace(/[^0-9.]/g, ''))}
                maxLength={10}
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
              />
            </div>

            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Code size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">工程代码</span>
              </div>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                onBlur={(e) => setVehicleModel(e.target.value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase())}
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck="false"
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal uppercase"
              />
            </div>
          </div>

          {/* Group 2: 生产阶段 & 总里程数 */}
          <div className="flex gap-[8px] w-full">
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Layers size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">生产阶段</span>
              </div>
              <div className="flex items-center justify-end gap-[4px] flex-1 min-w-0 ml-1 sm:ml-4">
                <CustomSelect
                  value={productionStage}
                  onChange={setProductionStage}
                  options={['APPV', 'PPV', 'NS', 'VDC', 'S', 'STC']}
                  className="w-full h-full"
                  textColor="text-slate-900 dark:text-white font-[700] text-[16px]"
                />
              </div>
            </div>
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Gauge size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">总里程数</span>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={mileage}
                onChange={(e) => setMileage(e.target.value.replace(/\D/g, ''))}
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] min-w-0 flex-1 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
              />
            </div>
          </div>
          {/* Group 3: 测试环境 & 测试人员 */}
          <div className="flex gap-[8px] w-full">
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Monitor size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">测试环境</span>
              </div>
              <div className="flex items-center justify-end gap-[4px] flex-1 min-w-0 ml-1 sm:ml-4">
                <CustomSelect
                  value={testEnv}
                  onChange={setTestEnv}
                  options={['生产', '测试']}
                  className="w-full h-full"
                  textColor="text-slate-900 dark:text-white font-[700] text-[16px]"
                />
              </div>
            </div>
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <User size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">测试人员</span>
              </div>
              <input
                type="text"
                value={tester}
                onChange={(e) => setTester(e.target.value)}
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
              />
            </div>
          </div>
          {/* Row 3.5: 测试手机版本 */}
          <div className="flex gap-[8px] w-full">
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Smartphone size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">iOS 版本</span>
              </div>
              <input
                type="text"
                value={iosVersion}
                onChange={(e) => setIosVersion(e.target.value)}
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
              />
            </div>
            <div className="flex-1 bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[10px] sm:px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all min-w-0">
              <div className="flex items-center gap-[6px] sm:gap-[10px] shrink-0">
                <Smartphone size={26} className="text-slate-900 dark:text-white p-[2px] shrink-0" strokeWidth={1.5} />
                <span className="text-[13px] sm:text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1] whitespace-nowrap">Android 版本</span>
              </div>
              <input
                type="text"
                value={androidVersion}
                onChange={(e) => setAndroidVersion(e.target.value)}
                placeholder=""
                className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-1 sm:ml-2 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
              />
            </div>
          </div>
          {/* Row 4: 测试地址 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all">
            <div className="flex items-center gap-[14px] shrink-0">
              <MapPin size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">测试地址</span>
            </div>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder=""
              className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] flex-1 min-w-0 ml-4 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-normal"
            />
          </div>
          {/* Row 7: 总线架构 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all">
            <div className="flex items-center gap-[14px] shrink-0">
              <Network size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">总线架构</span>
            </div>
            <div className="flex items-center justify-end gap-[4px] flex-1 min-w-0 ml-4">
              <CustomSelect
                value={architecture}
                onChange={setArchitecture}
                options={ARCHITECTURES}
                className="w-full h-full"
                textColor="text-slate-900 dark:text-white font-[700] text-[16px]"
              />
            </div>
          </div>
          {/* Row 8: 娱乐系统 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all">
            <div className="flex items-center gap-[14px] shrink-0">
              <Music size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">娱乐系统</span>
            </div>
            <div className="flex items-center justify-end gap-[4px] flex-1 min-w-0 ml-4">
              <CustomSelect
                value={iviModule}
                onChange={setIviModule}
                options={IVI_MODULES}
                className="w-full h-full"
                textColor="text-slate-900 dark:text-white font-[700] text-[16px]"
              />
            </div>
          </div>
          {/* Row 9: 通讯模块 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] h-[44px] px-[16px] flex items-center justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all">
            <div className="flex items-center gap-[14px] shrink-0">
              <Radio size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">通讯模块</span>
            </div>
            <div className="flex items-center justify-end gap-[4px] flex-1 min-w-0 ml-4">
              <CustomSelect
                value={commModule}
                onChange={setCommModule}
                options={COMM_MODULES}
                className="w-full h-full"
                textColor="text-slate-900 dark:text-white font-[700] text-[16px]"
              />
            </div>
          </div>
          {/* Row 10: 现场环境照片 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] flex flex-col gap-[10px] pt-[10px] pb-[14px]">
            <div className="flex items-center justify-between px-[16px]">
              <div className="flex items-center gap-[14px] shrink-0">
                <Camera size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
                <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">现场环境照片</span>
              </div>
              <button
                onClick={() => handleAddMedia('env')}
                className="w-[32px] h-[32px] rounded-md border border-slate-300 dark:border-[#3c3c43] bg-slate-100 dark:bg-[#1c1c1e] flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#2c2c2e] transition-colors active:scale-95"
              >
                <CameraIcon size={18} className="text-slate-900 dark:text-white" strokeWidth={2} />
              </button>
            </div>
            {envPhotos && envPhotos.length > 0 && (
              <div className="flex gap-[8px] pl-[62px] pr-[16px] overflow-x-auto pt-[2px] pb-[8px]">
                {envPhotos.map((photo, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-[4px] flex-shrink-0">
                    <button
                      onClick={() => setEnvPhotos(prev => prev.filter((_, i) => i !== idx))}
                      className="w-[16px] h-[16px] rounded-full bg-[#ef4444] flex items-center justify-center"
                    >
                      <X size={10} className="text-slate-900 dark:text-white" strokeWidth={3} />
                    </button>
                    <div
                      key={idx}
                      className="w-[48px] h-[40px] rounded-md bg-slate-100 dark:bg-[#1c1c1e] overflow-hidden border border-slate-200 dark:border-[#2c2c2e]/50 cursor-pointer hover:ring-2 hover:ring-[#3b82f6] transition-all active:scale-95"
                      onClick={() => setLightbox({ images: envPhotos, index: idx })}
                    >
                      <img src={photo} className="w-full h-full object-cover" alt={`env ${idx}`} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Row 11: 备注 */}
          <div className="bg-white dark:bg-[#1e293b] shadow-sm dark:shadow-none border border-slate-200/60 dark:border-[#334155] rounded-[16px] min-h-[44px] px-[16px] flex items-start justify-between group focus-within:ring-1 focus-within:ring-[#007AFF] transition-all py-[12px]">
            <div className="flex items-center gap-[14px] shrink-0 mt-[3px]">
              <FileText size={26} className="text-slate-900 dark:text-white p-[2px]" strokeWidth={1.5} />
              <span className="text-[14px] font-[600] text-slate-500 dark:text-[#cbd5e1]">备注</span>
            </div>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="bg-transparent text-right outline-none text-slate-900 dark:text-white font-[700] text-[16px] w-1/2 resize-none min-h-[30px] h-auto overflow-hidden ml-2"
              rows={1}
              onInput={(e) => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }}
            />
          </div>

          {/* Data Validation Alert */}
          {(!vehicleModel || !vin || !tester || !mileage) && (
            <div className="flex items-center gap-3 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-[10px] font-black uppercase tracking-widest mt-4">
              <Info size={16} className="shrink-0" />
              <span>{`请填写 ${FIELD_LABELS.vin.split(' / ')[1]}, ${FIELD_LABELS.vehicleModel.split(' / ')[0]}, ${FIELD_LABELS.mileage?.split(' / ')[0] || 'Mileage'} ,  ${FIELD_LABELS.tester?.split(' / ')[0] || 'Tester'}后再继续执行测试。`} </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
