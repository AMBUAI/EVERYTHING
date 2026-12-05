import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  PdfCompressorTool,
  PdfCropResizeTool,
  PdfExtractTool,
  PdfMergerTool,
  PdfOrganizerTool,
  PdfSplitterTool,
  PdfViewerTool,
} from './partA';
import {
  CsvToolsView,
  DocCompareMetadataTool,
  DocScannerTool,
  DocToPdfTool,
  DocUtilitiesTool,
  ImgToDocxTool,
  OfficeViewersTool,
  PdfAnnotateSignTool,
  PdfMetadataTool,
  PdfSecurityGuideTool,
  PdfStampTool,
} from './partB';

import {
  ImageToPdfB2Tool,
  PdfPageOrganiserB2Tool,
  PdfPageSubsetB2Tool,
  PdfRotatorB2Tool,
  PdfSplitterB2Tool,
  PdfToImageTool,
} from './batch02Pages';
import {
  PdfMetadataEditorB2Tool,
  PdfMetadataViewerB2Tool,
  PdfPageNumberingB2Tool,
  PdfPageSizeAnalyserTool,
  PdfPasswordProtectorTool,
  PdfPasswordRemoverTool,
  PdfRepairValidatorTool,
  PdfWatermarkB2Tool,
} from './batch02SecurityMeta';
import {
  DocumentPageCounterTool,
  DocxExtractConvertB2Tool,
  PdfAnnotationB2Tool,
  PdfFormFillerTool,
  PdfSearchB2Tool,
  PdfSignaturePlacerTool,
  PdfTextExtractConvertTool,
  PdfToHtmlB2Tool,
  PdfToWordB2Tool,
  TextToPdfCreatorTool,
  WordToPdfB2Tool,
} from './batch02DocsText';
import {renderBatch10DesignPartA} from './batch10DesignPartA';
import {renderBatch10DesignPartB} from './batch10DesignPartB';

const Suite04View: React.FC<ToolComponentProps> = (props) => {
  const b10a = renderBatch10DesignPartA(props);
  if (b10a) return b10a;
  const b10b = renderBatch10DesignPartB(props);
  if (b10b) return b10b;
  switch (props.tool.componentKey) {
    case 's04-viewer': return <PdfViewerTool {...props} />;
    case 's04-merger': return <PdfMergerTool {...props} />;
    case 's04-splitter': return <PdfSplitterTool {...props} />;
    case 's04-organizer': return <PdfOrganizerTool {...props} />;
    case 's04-cropresize': return <PdfCropResizeTool {...props} />;
    case 's04-compressor': return <PdfCompressorTool {...props} />;
    case 's04-extract': return <PdfExtractTool {...props} />;
    case 's04-metadata': return <PdfMetadataTool {...props} />;
    case 's04-security': return <PdfSecurityGuideTool {...props} />;
    case 's04-stamp': return <PdfStampTool {...props} />;
    case 's04-annotate': return <PdfAnnotateSignTool {...props} />;
    case 's04-topdf': return <DocToPdfTool {...props} />;
    case 's04-office': return <OfficeViewersTool {...props} />;
    case 's04-imgtodocx': return <ImgToDocxTool {...props} />;
    case 's04-scanner': return <DocScannerTool {...props} />;
    case 's04-compare': return <DocCompareMetadataTool {...props} />;
    case 's04-csv': return <CsvToolsView {...props} />;
    case 's04-utils': return <DocUtilitiesTool {...props} />;
    // Batch 02 (102, 104–130)
    case 's04-b2-splitter': return <PdfSplitterB2Tool {...props} />;
    case 's04-b2-to-image': return <PdfToImageTool {...props} />;
    case 's04-b2-img-to-pdf': return <ImageToPdfB2Tool {...props} />;
    case 's04-b2-rotator': return <PdfRotatorB2Tool {...props} />;
    case 's04-b2-organiser': return <PdfPageOrganiserB2Tool {...props} />;
    case 's04-b2-extractor': return <PdfPageSubsetB2Tool {...props} mode="extract" />;
    case 's04-b2-deleter': return <PdfPageSubsetB2Tool {...props} mode="delete" />;
    case 's04-b2-numbering': return <PdfPageNumberingB2Tool {...props} />;
    case 's04-b2-watermark': return <PdfWatermarkB2Tool {...props} />;
    case 's04-b2-protect': return <PdfPasswordProtectorTool {...props} />;
    case 's04-b2-unlock': return <PdfPasswordRemoverTool {...props} />;
    case 's04-b2-meta-edit': return <PdfMetadataEditorB2Tool {...props} />;
    case 's04-b2-meta-view': return <PdfMetadataViewerB2Tool {...props} />;
    case 's04-b2-text-extract': return <PdfTextExtractConvertTool {...props} mode="extract" />;
    case 's04-b2-search': return <PdfSearchB2Tool {...props} />;
    case 's04-b2-size-analyser': return <PdfPageSizeAnalyserTool {...props} />;
    case 's04-b2-to-text': return <PdfTextExtractConvertTool {...props} mode="convert" />;
    case 's04-b2-to-html': return <PdfToHtmlB2Tool {...props} />;
    case 's04-b2-to-docx': return <PdfToWordB2Tool {...props} />;
    case 's04-b2-word-to-pdf': return <WordToPdfB2Tool {...props} />;
    case 's04-b2-docx-text': return <DocxExtractConvertB2Tool {...props} mode="text" />;
    case 's04-b2-docx-html': return <DocxExtractConvertB2Tool {...props} mode="html" />;
    case 's04-b2-text-to-pdf': return <TextToPdfCreatorTool {...props} />;
    case 's04-b2-page-counter': return <DocumentPageCounterTool {...props} />;
    case 's04-b2-form-filler': return <PdfFormFillerTool {...props} />;
    case 's04-b2-annotate': return <PdfAnnotationB2Tool {...props} />;
    case 's04-b2-signature': return <PdfSignaturePlacerTool {...props} />;
    case 's04-b2-repair': return <PdfRepairValidatorTool {...props} />;
    default: return <PdfViewerTool {...props} />;
  }
};

export default Suite04View;
