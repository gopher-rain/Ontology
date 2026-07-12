/**
 * Turtle (.ttl) 格式解析器
 * 解析 Turtle 语法的 OWL/RDF 文件，提取概念、属性、实例
 */

class TurtleParser {
  constructor() {
    this.prefixes = {};   // prefix -> full IRI
    this.triples = [];    // { subject, predicate, object, objectType, lang, datatype }
  }

  /**
   * 展开前缀引用为完整 IRI
   */
  expandPrefixed(term) {
    if (!term) return term;
    term = term.trim();
    // 已经是完整 IRI
    if (term.startsWith('<') && term.endsWith('>')) {
      return term.slice(1, -1);
    }
    // 前缀引用 如 fin:Company
    const colonIdx = term.indexOf(':');
    if (colonIdx >= 0) {
      const prefix = term.substring(0, colonIdx);
      const local = term.substring(colonIdx + 1);
      if (this.prefixes[prefix]) {
        return this.prefixes[prefix] + local;
      }
    }
    // 特殊: 'a' = rdf:type
    if (term === 'a') {
      return 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    }
    return term;
  }

  /**
   * 主解析入口
   */
  parse(text) {
    // 清理 BOM 和多余空白
    if (text.charCodeAt(0) === 0xFEFF) {
      text = text.slice(1);
    }

    let pos = 0;
    const len = text.length;

    const skipWhitespaceAndComments = () => {
      while (pos < len) {
        // 跳过空白
        if (/\s/.test(text[pos])) { pos++; continue; }
        // 跳过注释
        if (text[pos] === '#') {
          while (pos < len && text[pos] !== '\n') pos++;
          continue;
        }
        break;
      }
    };

    // 解析 @prefix
    const parsePrefix = () => {
      // @prefix prefix: <IRI> .
      if (!text.substring(pos).startsWith('@prefix')) return false;
      pos += 7; // skip '@prefix'
      skipWhitespaceAndComments();

      // 读取 prefix 名
      let prefixName = '';
      while (pos < len && text[pos] !== ':' && text[pos] !== ' ') {
        prefixName += text[pos]; pos++;
      }
      if (text[pos] === ':') pos++; // skip ':'
      skipWhitespaceAndComments();

      // 读取 IRI
      if (text[pos] !== '<') return false;
      pos++; // skip '<'
      let iri = '';
      while (pos < len && text[pos] !== '>') {
        iri += text[pos]; pos++;
      }
      pos++; // skip '>'
      skipWhitespaceAndComments();
      if (text[pos] === '.') pos++; // skip '.'

      this.prefixes[prefixName] = iri;
      return true;
    };

    // 跳过 @base
    const parseBase = () => {
      if (!text.substring(pos).startsWith('@base')) return false;
      pos += 5;
      // 跳过直到 .
      while (pos < len && text[pos] !== '.') pos++;
      if (pos < len) pos++;
      return true;
    };

    // 解析 IRI <...>
    const parseIRI = () => {
      if (text[pos] !== '<') return null;
      pos++;
      let iri = '';
      while (pos < len && text[pos] !== '>') {
        iri += text[pos]; pos++;
      }
      pos++; // skip '>'
      return '<' + iri + '>';
    };

    // 解析字符串字面量 "..."" 或 '''...'''
    const parseString = () => {
      if (text[pos] !== '"') return null;

      // 检查是否是三引号
      if (text.substring(pos, pos + 3) === '"""') {
        pos += 3;
        let str = '';
        while (pos < len && text.substring(pos, pos + 3) !== '"""') {
          if (text[pos] === '\\' && pos + 1 < len) {
            str += this._unescape(text[pos + 1]);
            pos += 2;
          } else {
            str += text[pos]; pos++;
          }
        }
        pos += 3; // skip closing """
        return str;
      }

      pos++; // skip opening "
      let str = '';
      while (pos < len && text[pos] !== '"') {
        if (text[pos] === '\\' && pos + 1 < len) {
          str += this._unescape(text[pos + 1]);
          pos += 2;
        } else {
          str += text[pos]; pos++;
        }
      }
      pos++; // skip closing "
      return str;
    };

    // 解析一个字面量 (可能带语言标签或数据类型)
    const parseLiteral = () => {
      const value = parseString();
      if (value === null) return null;

      let lang = null;
      let datatype = null;

      // 语言标签 @zh
      if (pos < len && text[pos] === '@') {
        pos++;
        let tag = '';
        while (pos < len && /[a-zA-Z\-]/.test(text[pos])) {
          tag += text[pos]; pos++;
        }
        lang = tag;
      }
      // 数据类型 ^^type
      else if (pos + 1 < len && text[pos] === '^' && text[pos + 1] === '^') {
        pos += 2;
        let dt = '';
        if (text[pos] === '<') {
          dt = parseIRI();
        } else {
          while (pos < len && !/[\s;,\.\[\]()]/.test(text[pos])) {
            dt += text[pos]; pos++;
          }
          dt = this.expandPrefixed(dt);
        }
        datatype = dt.replace(/[<>]/g, '');
      }

      return { value, lang, datatype, isLiteral: true };
    };

    // 解析空白节点 [...]
    const parseBlankNode = () => {
      if (text[pos] !== '[') return null;
      pos++; // skip '['
      skipWhitespaceAndComments();

      // 空空白节点 []
      if (text[pos] === ']') { pos++; return { isBlank: true, id: '_:b' + (this._blankCounter++), triples: [] }; }

      const blankId = '_:b' + (this._blankCounter++);
      const blankTriples = [];

      // 解析空白节点内部的谓词-对象对
      while (pos < len && text[pos] !== ']') {
        skipWhitespaceAndComments();
        if (text[pos] === ']') break;

        // 解析谓词
        const pred = this._parseTerm(pos, text, len, parseIRI, parseString, () => this.expandPrefixed.bind(this));
        const predicate = this._readTerm();
        skipWhitespaceAndComments();

        // 解析对象列表
        while (pos < len && text[pos] !== ']' && text[pos] !== ';') {
          skipWhitespaceAndComments();
          const obj = this._readValue();
          if (obj) {
            blankTriples.push({ predicate, object: obj });
          }
          skipWhitespaceAndComments();
          if (pos < len && text[pos] === ',') { pos++; continue; }
          break;
        }
        skipWhitespaceAndComments();
        if (pos < len && text[pos] === ';') { pos++; continue; }
      }

      if (pos < len && text[pos] === ']') pos++; // skip ']'
      return { isBlank: true, id: blankId, triples: blankTriples };
    };

    // 解析列表 (...)
    const parseList = () => {
      if (text[pos] !== '(') return null;
      pos++; // skip '('
      const items = [];
      while (pos < len) {
        skipWhitespaceAndComments();
        if (text[pos] === ')') { pos++; break; }
        const item = this._readValue();
        if (item) items.push(item);
      }
      return { isList: true, items };
    };

    // 通用值读取
    this._blankCounter = 0;
    this._readValue = () => {
      skipWhitespaceAndComments();
      if (pos >= len) return null;

      // IRI
      if (text[pos] === '<') return parseIRI();
      // 字符串
      if (text[pos] === '"') return parseLiteral();
      // 空白节点
      if (text[pos] === '[') return parseBlankNode();
      // 列表
      if (text[pos] === '(') return parseList();
      // 布尔值
      if (text.substring(pos, pos + 4) === 'true' && /[\s;,\.\[\]()]/.test(text[pos + 4] || ' ')) {
        pos += 4;
        return { value: 'true', datatype: 'http://www.w3.org/2001/XMLSchema#boolean', isLiteral: true };
      }
      if (text.substring(pos, pos + 5) === 'false' && /[\s;,\.\[\]()]/.test(text[pos + 5] || ' ')) {
        pos += 5;
        return { value: 'false', datatype: 'http://www.w3.org/2001/XMLSchema#boolean', isLiteral: true };
      }
      // 数字
      if (/[\d\-\+]/.test(text[pos])) {
        let num = '';
        while (pos < len && /[\d\.\-\+eE]/.test(text[pos])) {
          num += text[pos]; pos++;
        }
        return { value: num, datatype: 'http://www.w3.org/2001/XMLSchema#integer', isLiteral: true };
      }
      // 前缀名或关键字
      let term = '';
      while (pos < len && !/[\s;,\.\[\]()#]/.test(text[pos])) {
        term += text[pos]; pos++;
      }
      if (term === 'a') return 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
      if (term) return this.expandPrefixed(term);
      return null;
    };

    this._readTerm = () => {
      return this._readValue();
    };

    // ===== 主解析循环 =====
    while (pos < len) {
      skipWhitespaceAndComments();
      if (pos >= len) break;

      // @prefix
      if (text[pos] === '@') {
        if (text.substring(pos).startsWith('@prefix')) {
          parsePrefix();
          continue;
        }
        if (text.substring(pos).startsWith('@base')) {
          parseBase();
          continue;
        }
        // 跳过其他 @ 指令
        while (pos < len && text[pos] !== '.') pos++;
        if (pos < len) pos++;
        continue;
      }

      // 解析主语
      const subject = this._readValue();
      if (!subject) {
        // 跳过无法解析的字符
        if (pos < len) pos++;
        continue;
      }

      skipWhitespaceAndComments();

      // 解析谓词-对象对
      while (pos < len && text[pos] !== '.') {
        skipWhitespaceAndComments();
        if (pos >= len || text[pos] === '.') break;

        // 解析谓词
        const predicate = this._readValue();
        if (!predicate) break;

        skipWhitespaceAndComments();

        // 解析对象列表（逗号分隔）
        while (pos < len && text[pos] !== ';' && text[pos] !== '.') {
          skipWhitespaceAndComments();
          if (pos >= len || text[pos] === ';' || text[pos] === '.') break;

          const object = this._readValue();
          if (object) {
            const triple = {
              subject: typeof subject === 'string' ? subject : (subject.id || subject.value || ''),
              predicate: typeof predicate === 'string' ? predicate : '',
              object: object,
            };
            this.triples.push(triple);

            // 如果是空白节点对象，也要注册其内部三元组
            if (object && object.isBlank && object.triples) {
              for (const bt of object.triples) {
                this.triples.push({
                  subject: object.id,
                  predicate: typeof bt.predicate === 'string' ? bt.predicate : '',
                  object: bt.object,
                });
              }
            }
          }

          skipWhitespaceAndComments();
          if (pos < len && text[pos] === ',') { pos++; continue; }
          break;
        }

        skipWhitespaceAndComments();
        if (pos < len && text[pos] === ';') { pos++; continue; }
      }

      if (pos < len && text[pos] === '.') pos++;
    }

    return this._buildResult();
  }

  _unescape(ch) {
    const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'" };
    return map[ch] || ch;
  }

  _parseTerm() { return null; } // stub

  /**
   * 将三元组分组并构建结构化结果
   */
  _buildResult() {
    const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    const OWL_CLASS = 'http://www.w3.org/2002/07/owl#Class';
    const OWL_OBJECT_PROPERTY = 'http://www.w3.org/2002/07/owl#ObjectProperty';
    const OWL_DATATYPE_PROPERTY = 'http://www.w3.org/2002/07/owl#DatatypeProperty';
    const OWL_NAMED_INDIVIDUAL = 'http://www.w3.org/2002/07/owl#NamedIndividual';
    const OWL_ONTOLOGY = 'http://www.w3.org/2002/07/owl#Ontology';
    const RDFS_SUBCLASS = 'http://www.w3.org/2000/01/rdf-schema#subClassOf';
    const RDFS_LABEL = 'http://www.w3.org/2000/01/rdf-schema#label';
    const RDFS_COMMENT = 'http://www.w3.org/2000/01/rdf-schema#comment';
    const RDFS_DOMAIN = 'http://www.w3.org/2000/01/rdf-schema#domain';
    const RDFS_RANGE = 'http://www.w3.org/2000/01/rdf-schema#range';

    // 按主语分组
    const subjectMap = {};
    for (const t of this.triples) {
      if (!t.subject || !t.predicate) continue;
      if (!subjectMap[t.subject]) subjectMap[t.subject] = [];
      subjectMap[t.subject].push(t);
    }

    const result = {
      ontology: null,
      classes: [],
      objectProperties: [],
      datatypeProperties: [],
      individuals: [],
      namespaces: Object.entries(this.prefixes),
    };

    // 辅助函数：获取对象的文本值
    const getTextValue = (obj) => {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      if (obj.isLiteral) return obj.value;
      return '';
    };

    // 辅助函数：获取对象的 IRI 值
    const getIriValue = (obj) => {
      if (!obj) return null;
      if (typeof obj === 'string') return obj.replace(/[<>]/g, '');
      if (obj.isLiteral) return null;
      if (obj.isBlank) return obj.id;
      return null;
    };

    for (const [subject, triples] of Object.entries(subjectMap)) {
      const cleanSubject = subject.replace(/[<>]/g, '');
      const types = [];
      let label = '';
      let comment = '';
      let subClassOf = [];
      let domain = null;
      let range = null;
      const otherProps = {};

      for (const t of triples) {
        const pred = t.predicate.replace(/[<>]/g, '');
        const objIri = getIriValue(t.object);
        const objText = getTextValue(t.object);

        if (pred === RDF_TYPE) {
          if (objIri) types.push(objIri);
        } else if (pred === RDFS_LABEL) {
          if (t.object && t.object.isLiteral) label = t.object.value;
        } else if (pred === RDFS_COMMENT) {
          if (t.object && t.object.isLiteral) comment = t.object.value;
        } else if (pred === RDFS_SUBCLASS) {
          if (objIri && !objIri.startsWith('_:')) {
            subClassOf.push(objIri);
          } else if (t.object && t.object.isBlank) {
            // Restriction — 暂存
          }
        } else if (pred === RDFS_DOMAIN) {
          domain = objIri;
        } else if (pred === RDFS_RANGE) {
          range = objIri;
        } else {
          if (!otherProps[pred]) otherProps[pred] = [];
          if (t.object && t.object.isLiteral) {
            otherProps[pred].push(t.object.value);
          } else if (objIri) {
            otherProps[pred].push(objIri);
          }
        }
      }

      // 判断类型并归类
      if (types.includes(OWL_ONTOLOGY)) {
        result.ontology = { iri: cleanSubject, label, comment };
      }

      if (types.includes(OWL_CLASS)) {
        result.classes.push({
          iri: cleanSubject, label, comment,
          subClassOf: subClassOf,
        });
      }

      if (types.includes(OWL_OBJECT_PROPERTY)) {
        result.objectProperties.push({
          iri: cleanSubject, label, comment, domain, range,
        });
      }

      if (types.includes(OWL_DATATYPE_PROPERTY)) {
        result.datatypeProperties.push({
          iri: cleanSubject, label, comment, domain, range,
        });
      }

      if (types.includes(OWL_NAMED_INDIVIDUAL)) {
        // 找到非 NamedIndividual 的类型作为所属概念
        const conceptType = types.find(t =>
          t !== OWL_NAMED_INDIVIDUAL && t !== OWL_CLASS && t !== OWL_OBJECT_PROPERTY && t !== OWL_DATATYPE_PROPERTY
        );
        result.individuals.push({
          iri: cleanSubject, label, comment,
          conceptIri: conceptType || null,
          properties: otherProps,
        });
      }
    }

    return result;
  }
}

module.exports = { TurtleParser };
