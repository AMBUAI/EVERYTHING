import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  CaseConverterTool,
  DiffViewerTool,
  FindReplaceTool,
  JoinSplitSlugTool,
  LineTools,
  LoremGeneratorTool,
  ReadabilityTool,
  ReverseTool,
  WordCounterTool,
} from './partA';
import {
  BrailleNatoTool,
  CiphersTool,
  DictionaryTool,
  MarkdownStudioTool,
  MorseTool,
  TemplateBuilderTool,
  TextEncodersTool,
  TypingPracticeTool,
  UnicodeAsciiTool,
  WordplayTool,
} from './partB';
import {
  Base64CodecTool,
  BinaryNumberFormatterTool,
  CharCounterTool,
  HtmlEntityCodecTool,
  LineBreakConverterTool,
  NatoPhoneticTool,
  ReadingTimeCalcTool,
  RemoveDuplicateLinesTool,
  SlugConverterTool,
  SortLinesTool,
  SpeechTextPreparerTool,
  TextCleanerTool,
  TextIndentationTool,
  TextToAsciiTool,
  TextToBinaryTool,
  TextToHexTool,
  UrlCodecTool,
  WhitespaceVisualiserTool,
} from './partC';
import {renderBatch11LangPartA} from './batch11LangPartA';
import {renderBatch11LangPartB} from './batch11LangPartB';

const Suite03View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 'b11-1026': case 'b11-1027': case 'b11-1028': case 'b11-1029': case 'b11-1030':
    case 'b11-1031': case 'b11-1032': case 'b11-1033': case 'b11-1034': case 'b11-1035':
    case 'b11-1036': case 'b11-1037': case 'b11-1038': case 'b11-1039': case 'b11-1040':
    case 'b11-1041': case 'b11-1042': case 'b11-1043': case 'b11-1044': case 'b11-1045':
    case 'b11-1046': case 'b11-1047': case 'b11-1048': case 'b11-1049': case 'b11-1050':
      return renderBatch11LangPartA(props) ?? renderBatch11LangPartB(props);
    case 's03-counter': return <WordCounterTool {...props} />;
    case 's03-char-counter': return <CharCounterTool {...props} />;
    case 's03-readability': return <ReadabilityTool {...props} />;
    case 's03-case': return <CaseConverterTool {...props} />;
    case 's03-reverse': return <ReverseTool {...props} />;
    case 's03-lines': return <LineTools {...props} />;
    case 's03-dedup-lines': return <RemoveDuplicateLinesTool {...props} />;
    case 's03-sort-lines': return <SortLinesTool {...props} />;
    case 's03-cleaner': return <TextCleanerTool {...props} />;
    case 's03-findreplace': return <FindReplaceTool {...props} />;
    case 's03-diff': return <DiffViewerTool {...props} />;
    case 's03-joinsplit': return <JoinSplitSlugTool {...props} />;
    case 's03-slug': return <SlugConverterTool {...props} />;
    case 's03-binary': return <TextToBinaryTool {...props} />;
    case 's03-hex': return <TextToHexTool {...props} />;
    case 's03-ascii': return <TextToAsciiTool {...props} />;
    case 's03-url-codec': return <UrlCodecTool {...props} />;
    case 's03-html-entity': return <HtmlEntityCodecTool {...props} />;
    case 's03-base64': return <Base64CodecTool {...props} />;
    case 's03-nato': return <NatoPhoneticTool {...props} />;
    case 's03-binary-num': return <BinaryNumberFormatterTool {...props} />;
    case 's03-linebreak': return <LineBreakConverterTool {...props} />;
    case 's03-indent': return <TextIndentationTool {...props} />;
    case 's03-whitespace': return <WhitespaceVisualiserTool {...props} />;
    case 's03-reading-time': return <ReadingTimeCalcTool {...props} />;
    case 's03-speech-prep': return <SpeechTextPreparerTool {...props} />;
    case 's03-generator': return <LoremGeneratorTool {...props} />;
    case 's03-wordplay': return <WordplayTool {...props} />;
    case 's03-morse': return <MorseTool {...props} />;
    case 's03-braillenato': return <BrailleNatoTool {...props} />;
    case 's03-unicode': return <UnicodeAsciiTool {...props} />;
    case 's03-encoders': return <TextEncodersTool {...props} />;
    case 's03-ciphers': return <CiphersTool {...props} />;
    case 's03-markdown': return <MarkdownStudioTool {...props} />;
    case 's03-templates': return <TemplateBuilderTool {...props} />;
    case 's03-dictionary': return <DictionaryTool {...props} />;
    case 's03-practice': return <TypingPracticeTool {...props} />;
    default: return <WordCounterTool {...props} />;
  }
};

export default Suite03View;
