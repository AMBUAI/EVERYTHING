import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  ImageAdjustmentsTool,
  ImageBackgroundTool,
  ImageCompressConvertTool,
  ImageEffectsTool,
  ImageTransformTool,
} from './partA';
import {
  BatchImageTool,
  IconFaviconTool,
  ImageCollageMemeTool,
  ImageCompareTool,
  ImageExifTool,
  ImageFramingTool,
  ImageSplitStitchTool,
  PrintDpiTool,
} from './partB';
import {
  ImageBorderFrameB2Tool,
  ImageCollageMakerB2Tool,
  ImageCompressorB2Tool,
  ImageCropB2Tool,
  ImageFormatConverterB2Tool,
  ImageOverlayB2Tool,
  ImageResizerB2Tool,
  ImageRotateFlipB2Tool,
  ImageTransparencyB2Tool,
} from './batch02Transform';
import {
  ImageBgColourChangerB2Tool,
  ImagePixelEffectsB2Tool,
  ImagePixelatorB2Tool,
  ImageRegionPrivacyTool,
  ImageWatermarkB2Tool,
} from './batch02EffectsColor';
import {
  Base64ToImageB2Tool,
  ImageDimensionInspectorB2Tool,
  ImageExifInspectRemoveB2Tool,
  ImageHistogramAnalyserB2Tool,
  ImagePaletteExtractorB2Tool,
  ImagePixelPickerB2Tool,
  ImageToBase64B2Tool,
} from './batch02InspectMeta';
import {renderBatch14PhotoPartA} from './batch14PhotoPartA';
import {renderBatch14PhotoPartB} from './batch14PhotoPartB';

const Suite05View: React.FC<ToolComponentProps> = (props) => {
  const b14a = renderBatch14PhotoPartA(props);
  if (b14a) return b14a;
  const b14b = renderBatch14PhotoPartB(props);
  if (b14b) return b14b;
  switch (props.tool.componentKey) {
    case 's05-transform': return <ImageTransformTool {...props} />;
    case 's05-compress': return <ImageCompressConvertTool {...props} />;
    case 's05-background': return <ImageBackgroundTool {...props} />;
    case 's05-adjust': return <ImageAdjustmentsTool {...props} />;
    case 's05-effects': return <ImageEffectsTool {...props} />;
    case 's05-framing': return <ImageFramingTool {...props} />;
    case 's05-exif': return <ImageExifTool {...props} />;
    case 's05-compare': return <ImageCompareTool {...props} />;
    case 's05-collage': return <ImageCollageMemeTool {...props} />;
    case 's05-splitstitch': return <ImageSplitStitchTool {...props} />;
    case 's05-icons': return <IconFaviconTool {...props} />;
    case 's05-printdpi': return <PrintDpiTool {...props} />;
    case 's05-batch': return <BatchImageTool {...props} />;
    // Batch 02 (131–159)
    case 's05-b2-convert': return <ImageFormatConverterB2Tool {...props} />;
    case 's05-b2-compress': return <ImageCompressorB2Tool {...props} />;
    case 's05-b2-resize': return <ImageResizerB2Tool {...props} />;
    case 's05-b2-crop': return <ImageCropB2Tool {...props} />;
    case 's05-b2-rotate': return <ImageRotateFlipB2Tool {...props} mode="rotate" />;
    case 's05-b2-flip': return <ImageRotateFlipB2Tool {...props} mode="flip" />;
    case 's05-b2-watermark': return <ImageWatermarkB2Tool {...props} />;
    case 's05-b2-blur': return <ImageRegionPrivacyTool {...props} kind="blur" />;
    case 's05-b2-sharpen': return <ImagePixelEffectsB2Tool {...props} kind="sharpen" />;
    case 's05-b2-tone': return <ImagePixelEffectsB2Tool {...props} kind="tone" />;
    case 's05-b2-saturation': return <ImagePixelEffectsB2Tool {...props} kind="saturation" />;
    case 's05-b2-filters': return <ImagePixelEffectsB2Tool {...props} kind="filters" />;
    case 's05-b2-bg-change': return <ImageBgColourChangerB2Tool {...props} />;
    case 's05-b2-alpha': return <ImageTransparencyB2Tool {...props} />;
    case 's05-b2-to-b64': return <ImageToBase64B2Tool {...props} />;
    case 's05-b2-b64-to-img': return <Base64ToImageB2Tool {...props} />;
    case 's05-b2-picker': return <ImagePixelPickerB2Tool {...props} />;
    case 's05-b2-palette': return <ImagePaletteExtractorB2Tool {...props} />;
    case 's05-b2-inspector': return <ImageDimensionInspectorB2Tool {...props} />;
    case 's05-b2-meta-view': return <ImageExifInspectRemoveB2Tool {...props} mode="view" />;
    case 's05-b2-meta-remove': return <ImageExifInspectRemoveB2Tool {...props} mode="remove" />;
    case 's05-b2-border': return <ImageBorderFrameB2Tool {...props} />;
    case 's05-b2-collage': return <ImageCollageMakerB2Tool {...props} />;
    case 's05-b2-overlay': return <ImageOverlayB2Tool {...props} />;
    case 's05-b2-mosaic': return <ImageRegionPrivacyTool {...props} kind="mosaic" />;
    case 's05-b2-pixelate': return <ImagePixelatorB2Tool {...props} />;
    case 's05-b2-negative': return <ImagePixelEffectsB2Tool {...props} kind="negative" />;
    case 's05-b2-histogram': return <ImageHistogramAnalyserB2Tool {...props} />;
    case 's05-b2-grayscale': return <ImagePixelEffectsB2Tool {...props} kind="grayscale" />;
    default: return <ImageTransformTool {...props} />;
  }
};

export default Suite05View;
