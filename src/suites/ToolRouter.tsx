import React, {Suspense, lazy, useCallback, useEffect, useState} from 'react';
import {ToolResetContext, ToolShell} from '../components/ui/ToolShell';
import type {ToolComponentProps} from '../utils/toolHelpers';

const Suite01 = lazy(() => import('./suite01-conversion'));
const Suite02 = lazy(() => import('./suite02-math'));
const Suite03 = lazy(() => import('./suite03-text'));
const Suite04 = lazy(() => import('./suite04-pdf'));
const Suite05 = lazy(() => import('./suite05-image'));
const Suite06 = lazy(() => import('./suite06-audio'));
const Suite07 = lazy(() => import('./suite07-video'));
const Suite08 = lazy(() => import('./suite08-camera'));
const Suite09 = lazy(() => import('./suite09-dev'));
const Suite10 = lazy(() => import('./suite10-security'));
const Suite11 = lazy(() => import('./suite11-finance'));
const Suite12 = lazy(() => import('./suite12-datetime'));
const Suite13 = lazy(() => import('./suite13-device'));
const Suite14 = lazy(() => import('./suite14-network'));
const Suite15 = lazy(() => import('./suite15-files'));
const Suite16 = lazy(() => import('./suite16-education'));
const Suite17 = lazy(() => import('./suite17-health'));
const Suite18 = lazy(() => import('./suite18-travel'));
const Suite19 = lazy(() => import('./suite19-shopping'));
const Suite20 = lazy(() => import('./suite20-productivity'));
const Suite21 = lazy(() => import('./suite21-contacts'));
const Suite22 = lazy(() => import('./suite22-web'));
const Suite23 = lazy(() => import('./suite23-engineering'));
const Suite24 = lazy(() => import('./suite24-accessibility'));
const Suite25 = lazy(() => import('./suite25-environment'));
const Suite26 = lazy(() => import('./suite26-games'));
const Suite27 = lazy(() => import('./suite27-business'));
const Suite28 = lazy(() => import('./suite28-reference'));
const Suite29 = lazy(() => import('./suite29-online'));
const Suite30 = lazy(() => import('./suite30-settings'));
const Suite31 = lazy(() => import('./suite31-productivity-accessibility'));
const Suite32 = lazy(() => import('./suite32-small-business'));
const Suite33 = lazy(() => import('./suite33-file-data'));
const Suite34 = lazy(() => import('./suite34-internet-network'));
const Suite35 = lazy(() => import('./suite35-events-admin'));
const Suite36 = lazy(() => import('./suite36-research-analysis'));
const Suite37 = lazy(() => import('./suite37-design-publishing'));
const Suite38 = lazy(() => import('./suite38-legal-civic'));
const Suite39 = lazy(() => import('./suite39-device-browser'));
const Suite40 = lazy(() => import('./suite40-phone-sensors'));
const Suite41 = lazy(() => import('./suite41-translation-language'));
const Suite42 = lazy(() => import('./suite42-weather-sky-time'));
const Suite43 = lazy(() => import('./suite43-emergency-safety'));
const Suite44 = lazy(() => import('./suite44-pet-care'));
const Suite45 = lazy(() => import('./suite45-outdoor-camping'));
const Suite46 = lazy(() => import('./suite46-crafting-diy'));
const Suite47 = lazy(() => import('./suite47-collectibles'));
const Suite48 = lazy(() => import('./suite48-music-theory'));
const Suite49 = lazy(() => import('./suite49-mapping-gis'));
const Suite50 = lazy(() => import('./suite50-sports-athletics'));
const Suite51 = lazy(() => import('./suite51-laboratory-research'));
const Suite52 = lazy(() => import('./suite52-logistics-supply'));
const Suite53 = lazy(() => import('./suite53-manufacturing'));
const Suite54 = lazy(() => import('./suite54-hr-workforce'));
const Suite55 = lazy(() => import('./suite55-photography-studio'));
const Suite56 = lazy(() => import('./suite56-insurance-risk'));
const Suite57 = lazy(() => import('./suite57-banking-admin'));
const Suite58 = lazy(() => import('./suite58-retail-pos'));
const Suite59 = lazy(() => import('./suite59-hospitality-restaurant'));
const Suite60 = lazy(() => import('./suite60-telecom-radio'));
const Suite61 = lazy(() => import('./suite61-education-admin'));
const Suite62 = lazy(() => import('./suite62-property-facility'));
const Suite63 = lazy(() => import('./suite63-prof-services'));
const Suite64 = lazy(() => import('./suite64-fleet-transport'));
const Suite65 = lazy(() => import('./suite65-energy-utility'));
const Suite66 = lazy(() => import('./suite66-publishing-editorial'));
const Suite67 = lazy(() => import('./suite67-nonprofit-membership'));
const Suite68 = lazy(() => import('./suite68-construction-civil'));
const Suite69 = lazy(() => import('./suite69-aviation-maritime'));
const Suite70 = lazy(() => import('./suite70-healthcare-admin'));
const Suite71 = lazy(() => import('./suite71-it-service-desk'));
const Suite72 = lazy(() => import('./suite72-ecommerce'));
const Suite73 = lazy(() => import('./suite73-architecture-cad-bim'));
const Suite74 = lazy(() => import('./suite74-legal-practice'));
const Suite75 = lazy(() => import('./suite75-pharmacy-ops'));
const Suite76 = lazy(() => import('./suite76-laboratory-lims'));
const Suite77 = lazy(() => import('./suite77-oil-gas-ops'));
const Suite78 = lazy(() => import('./suite78-mining-minerals'));
const Suite79 = lazy(() => import('./suite79-jewellery-metals'));
const Suite80 = lazy(() => import('./suite80-travel-agency'));
const Suite81 = lazy(() => import('./suite81-library-archive'));
const Suite82 = lazy(() => import('./suite82-salon-spa'));
const Suite83 = lazy(() => import('./suite83-gym-sports'));
const Suite84 = lazy(() => import('./suite84-call-centre'));
const Suite85 = lazy(() => import('./suite85-cybersecurity'));
const Suite86 = lazy(() => import('./suite86-cloud-devops'));
const Suite87 = lazy(() => import('./suite87-ai-ml'));
const Suite88 = lazy(() => import('./suite88-field-service'));
const Suite89 = lazy(() => import('./suite89-government-admin'));
const Suite90 = lazy(() => import('./suite90-fisheries-aquaculture'));
const Suite91 = lazy(() => import('./suite91-textile-garment'));
const Suite92 = lazy(() => import('./suite92-entertainment-recommendations'));
const Suite93 = lazy(() => import('./suite93-human-anatomy'));
const Suite94 = lazy(() => import('./suite94-arms-military-history'));
const Suite95 = lazy(() => import('./suite95-geography-atlas'));
const Suite96 = lazy(() => import('./suite96-color-theory'));
const Suite97 = lazy(() => import('./suite97-legends'));

const SUITE_MAP: Record<string, React.LazyExoticComponent<React.ComponentType<ToolComponentProps>>> = {
  'suite-01': Suite01,
  'suite-02': Suite02,
  'suite-03': Suite03,
  'suite-04': Suite04,
  'suite-05': Suite05,
  'suite-06': Suite06,
  'suite-07': Suite07,
  'suite-08': Suite08,
  'suite-09': Suite09,
  'suite-10': Suite10,
  'suite-11': Suite11,
  'suite-12': Suite12,
  'suite-13': Suite13,
  'suite-14': Suite14,
  'suite-15': Suite15,
  'suite-16': Suite16,
  'suite-17': Suite17,
  'suite-18': Suite18,
  'suite-19': Suite19,
  'suite-20': Suite20,
  'suite-21': Suite21,
  'suite-22': Suite22,
  'suite-23': Suite23,
  'suite-24': Suite24,
  'suite-25': Suite25,
  'suite-26': Suite26,
  'suite-27': Suite27,
  'suite-28': Suite28,
  'suite-29': Suite29,
  'suite-30': Suite30,
  'suite-31': Suite31,
  'suite-32': Suite32,
  'suite-33': Suite33,
  'suite-34': Suite34,
  'suite-35': Suite35,
  'suite-36': Suite36,
  'suite-37': Suite37,
  'suite-38': Suite38,
  'suite-39': Suite39,
  'suite-40': Suite40,
  'suite-41': Suite41,
  'suite-42': Suite42,
  'suite-43': Suite43,
  'suite-44': Suite44,
  'suite-45': Suite45,
  'suite-46': Suite46,
  'suite-47': Suite47,
  'suite-48': Suite48,
  'suite-49': Suite49,
  'suite-50': Suite50,
  'suite-51': Suite51,
  'suite-52': Suite52,
  'suite-53': Suite53,
  'suite-54': Suite54,
  'suite-55': Suite55,
  'suite-56': Suite56,
  'suite-57': Suite57,
  'suite-58': Suite58,
  'suite-59': Suite59,
  'suite-60': Suite60,
  'suite-61': Suite61,
  'suite-62': Suite62,
  'suite-63': Suite63,
  'suite-64': Suite64,
  'suite-65': Suite65,
  'suite-66': Suite66,
  'suite-67': Suite67,
  'suite-68': Suite68,
  'suite-69': Suite69,
  'suite-70': Suite70,
  'suite-71': Suite71,
  'suite-72': Suite72,
  'suite-73': Suite73,
  'suite-74': Suite74,
  'suite-75': Suite75,
  'suite-76': Suite76,
  'suite-77': Suite77,
  'suite-78': Suite78,
  'suite-79': Suite79,
  'suite-80': Suite80,
  'suite-81': Suite81,
  'suite-82': Suite82,
  'suite-83': Suite83,
  'suite-84': Suite84,
  'suite-85': Suite85,
  'suite-86': Suite86,
  'suite-87': Suite87,
  'suite-88': Suite88,
  'suite-89': Suite89,
  'suite-90': Suite90,
  'suite-91': Suite91,
  'suite-92': Suite92,
  'suite-93': Suite93,
  'suite-94': Suite94,
  'suite-95': Suite95,
  'suite-96': Suite96,
  'suite-97': Suite97,
};

export const ToolRouter: React.FC<ToolComponentProps> = (props) => {
  const SuiteComponent = SUITE_MAP[props.tool.suiteId] || Suite01;
  const [resetNonce, setResetNonce] = useState(0);

  useEffect(() => {
    setResetNonce(0);
  }, [props.tool.id]);

  const triggerReset = useCallback(() => {
    setResetNonce((n) => n + 1);
  }, []);

  const suiteNum = Number(props.tool.suiteId.replace('suite-', ''));
  const needsOuterShell = Number.isFinite(suiteNum) && suiteNum >= 72;

  const content = (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500">
          Loading {props.tool.name}...
        </div>
      }
    >
      <SuiteComponent key={`${props.tool.id}-${resetNonce}`} {...props} />
    </Suspense>
  );

  return (
    <ToolResetContext.Provider value={triggerReset}>
      {needsOuterShell ? (
        <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
          {content}
        </ToolShell>
      ) : (
        content
      )}
    </ToolResetContext.Provider>
  );
};
