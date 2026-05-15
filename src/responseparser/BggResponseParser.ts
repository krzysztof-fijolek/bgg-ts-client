import { XMLParser } from 'fast-xml-parser';

export class BggResponseParser {
  private readonly parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      attributeNamePrefix: '@_',
      ignoreAttributes: false,
      parseTagValue: true,
      parseAttributeValue: true,
      removeNSPrefix: true,
      processEntities: true,
    });
  }

  async parseXmlToJs(xmlResponse: string): Promise<any> {
    return Promise.resolve(this.parser.parse(xmlResponse));
  }
}
