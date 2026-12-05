import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {CssBuildersTool, HtmlSvgWorkbench, JsRegexTool, JsonWorkbench, XmlWorkbench} from './partA';
import {HexViewerTool, IdsHashesCronTool, JwtInspectorTool, SqlSandboxTool, WebDevUtilsTool} from './partB';
import {
  CodeDiffComparatorB3Tool,
  CssFormatterB3Tool,
  CsvToJsonB3Tool,
  HtmlFormatterB3Tool,
  JsFormatterB3Tool,
  JsonFormatterB3Tool,
  JsonMinifierB3Tool,
  JsonToCsvB3Tool,
  JsonValidatorB3Tool,
  MarkdownPreviewB3Tool,
  SqlFormatterB3Tool,
  XmlFormatterB3Tool,
} from './batch03DataFormat';
import {
  ApiRequestBuilderB3Tool,
  AsciiTableB3Tool,
  ColourConverterB3Tool,
  CronGeneratorB3Tool,
  CssGradientGenB3Tool,
  CssRadiusGenB3Tool,
  CssShadowGenB3Tool,
  DevPasswordGenB3Tool,
  HashGeneratorB3Tool,
  HtmlEntityRefB3Tool,
  HttpStatusLookupB3Tool,
  MimeLookupB3Tool,
  RegexExplainerB3Tool,
  RegexTesterB3Tool,
  TimestampConverterB3Tool,
  UrlParserB3Tool,
  UrlQueryBuilderB3Tool,
  UuidGeneratorB3Tool,
} from './batch03WebCssRef';

const Suite09View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's09-json': return <JsonWorkbench {...props} />;
    case 's09-xml': return <XmlWorkbench {...props} />;
    case 's09-htmlsvg': return <HtmlSvgWorkbench {...props} />;
    case 's09-css': return <CssBuildersTool {...props} />;
    case 's09-jsregex': return <JsRegexTool {...props} />;
    case 's09-sql': return <SqlSandboxTool {...props} />;
    case 's09-hex': return <HexViewerTool {...props} />;
    case 's09-webutils': return <WebDevUtilsTool {...props} />;
    case 's09-ids': return <IdsHashesCronTool {...props} />;
    case 's09-jwt': return <JwtInspectorTool {...props} />;
    // Batch 03 (226–255)
    case 's09-b3-json-fmt': return <JsonFormatterB3Tool {...props} />;
    case 's09-b3-json-val': return <JsonValidatorB3Tool {...props} />;
    case 's09-b3-json-min': return <JsonMinifierB3Tool {...props} />;
    case 's09-b3-json-csv': return <JsonToCsvB3Tool {...props} />;
    case 's09-b3-csv-json': return <CsvToJsonB3Tool {...props} />;
    case 's09-b3-xml-fmt': return <XmlFormatterB3Tool {...props} />;
    case 's09-b3-html-fmt': return <HtmlFormatterB3Tool {...props} />;
    case 's09-b3-css-fmt': return <CssFormatterB3Tool {...props} />;
    case 's09-b3-js-fmt': return <JsFormatterB3Tool {...props} />;
    case 's09-b3-sql-fmt': return <SqlFormatterB3Tool {...props} />;
    case 's09-b3-md-preview': return <MarkdownPreviewB3Tool {...props} />;
    case 's09-b3-regex-test': return <RegexTesterB3Tool {...props} />;
    case 's09-b3-regex-explain': return <RegexExplainerB3Tool {...props} />;
    case 's09-b3-url-parse': return <UrlParserB3Tool {...props} />;
    case 's09-b3-url-query': return <UrlQueryBuilderB3Tool {...props} />;
    case 's09-b3-uuid-gen': return <UuidGeneratorB3Tool {...props} />;
    case 's09-b3-hash-gen': return <HashGeneratorB3Tool {...props} />;
    case 's09-b3-pw-gen': return <DevPasswordGenB3Tool {...props} />;
    case 's09-b3-api-req': return <ApiRequestBuilderB3Tool {...props} />;
    case 's09-b3-http-status': return <HttpStatusLookupB3Tool {...props} />;
    case 's09-b3-timestamp': return <TimestampConverterB3Tool {...props} />;
    case 's09-b3-cron-gen': return <CronGeneratorB3Tool {...props} />;
    case 's09-b3-colour-conv': return <ColourConverterB3Tool {...props} />;
    case 's09-b3-css-grad': return <CssGradientGenB3Tool {...props} />;
    case 's09-b3-css-shadow': return <CssShadowGenB3Tool {...props} />;
    case 's09-b3-css-radius': return <CssRadiusGenB3Tool {...props} />;
    case 's09-b3-html-entities': return <HtmlEntityRefB3Tool {...props} />;
    case 's09-b3-ascii-table': return <AsciiTableB3Tool {...props} />;
    case 's09-b3-mime-lookup': return <MimeLookupB3Tool {...props} />;
    case 's09-b3-code-diff': return <CodeDiffComparatorB3Tool {...props} />;
    default: return <JsonWorkbench {...props} />;
  }
};

export default Suite09View;
