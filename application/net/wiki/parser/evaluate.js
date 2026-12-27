/**
 * @name CeL function for MediaWiki (Wikipedia / 維基百科): parse wikitext 解析維基語法
 * 
 * @fileoverview 本檔案包含了 MediaWiki 自動化作業用程式庫的子程式庫。
 * 
 * TODO:<code>

read https://www.mediawiki.org/wiki/Help:TemplateData#Template_data_parameters
	https://www.mediawiki.org/w/api.php?action=help&modules=templatedata
parser [[WP:維基化]] [[w:en:Wikipedia:AutoWikiBrowser/General fixes]] [[w:en:Wikipedia:WikiProject Check Wikipedia]]
https://www.mediawiki.org/wiki/API:Edit_-_Set_user_preferences

</code>
 * 
 * @since 2022/10/28 13:28:55 拆分自 CeL.application.net.wiki.wikitext
 */

// More examples: see /_test suite/test.js
// Wikipedia bots demo: https://github.com/kanasimi/wikibot
'use strict';
// 'use asm';

// --------------------------------------------------------------------------------------------

// 不採用 if 陳述式，可以避免 Eclipse JSDoc 與 format 多縮排一層。
typeof CeL === 'function' && CeL.run({
	// module name
	name : 'application.net.wiki.parser.evaluate',
	// for_each_subelement
	require : 'application.net.wiki.parser.'
	// strftime
	+ '|data.date.',

	// 設定不匯出的子函式。
	no_extend : 'this,*',

	// 為了方便格式化程式碼，因此將 module 函式主體另外抽出。
	code : module_code
});

function module_code(library_namespace) {

	// requiring
	var wiki_API = library_namespace.application.net.wiki, for_each_subelement = wiki_API.parser.parser_prototype.each, strftime = library_namespace.date.Date_to_String.parser.strftime;

	// --------------------------------------------------------------------------------------------

	function show_stack_length(token) {
		Error.stackTraceLimit = Infinity;
		var stack = '' + (new Error).stack;
		Error.stackTraceLimit = 2;
		console.trace(token.toString(), stack.length);
		if (stack.length > 10000
				&& !globalThis.meet_condition_to_stop_recursion
				&& token.toString()
						.includes('{{#time:n|1-{{trim|{{{2}}}}}-1}}')
				&& token.toString() === '1-{{trim|{{{2}}}}}-1') {
			globalThis.meet_condition_to_stop_recursion = true;
			console.log([ '' + token ]);
			// console.trace(['' + token, arguments ]);
			// console.trace(['' + token, '' + parent_token ]);
			// throw new Error('RangeError: Maximum call stack size exceeded?');
		}
		Error.stackTraceLimit = 10;
	}
	function is_invalid_page_title(page_title_string) {
		if (!page_title_string && page_title_string !== 0)
			return true;
		// e.g., "{{#ifexist: A#C | exists | doesn't exist }}"
		page_title_string = page_title_string.replace(/#.*$/, '').trim();
		return !page_title_string
				|| wiki_API.PATTERN_invalid_page_name_characters
						.test(page_title_string);
	}

	function get_parameters_of_token(token) {
		var parameters_hash = Object.create(null);
		for_each_subelement.call(token, 'parameter', function(parameter_token) {
			parameters_hash[parameter_token[0]] = true;
		});
		return parameters_hash;
	}

	/**
	 * 演算/轉換 wikitext 中的所有 {{{parameter}}}。
	 * 
	 * 警告: convert_parameter() 不會改變 token.parameters，因此可能需要 re-parse。
	 * 
	 * @param {String}wikitext
	 *            模板 wikitext。
	 * @param {Object}parameters
	 *            呼叫模板的參數。
	 * @param {Object}[options]
	 *            附加參數/設定選擇性/特殊功能與選項。
	 * @returns 轉換過參數的 wikitext。
	 */
	function convert_parameter(wikitext, parameters, options) {
		if (!parameters)
			parameters = Object.create(null);
		var template_caller;
		if (parameters.type === 'transclusion') {
			template_caller = parameters;
			parameters = template_caller.parameters;
		}

		var session = wiki_API.session_of_options(options);

		var parsed = wikitext;
		if (typeof wikitext === 'string') {
			parsed = wiki_API.parse(wikitext, options);
		}
		// console.trace([ wikitext, options ]);
		// console.trace(parsed);
		if (template_caller
				&& template_caller === options.latest_template_token_expanded) {
			// 已轉換過參數，避免後續解析重新 call convert_parameter()。
			// options.template_token_called 還有用處，因此不 delete，這時可設定
			// options.latest_template_token_expanded。
			return parsed;
		}

		var have_template_parameters;
		/** {Boolean}有複雜的參數名稱。 */
		var has_complex_parameter_name, need_convert_parameter_again, need_re_parse;
		for_each_subelement.call(parsed, 'parameter', function(token, index,
				parent) {
			if ('from_parameter_NO' in token) {
				/**
				 * No more expand, e.g., [[Template:无锡地铁车站编号]] <code>

				[[Template:T1]]:
				{{T2|{{#if:{{{1|}}}|{{{1|}}}|1}}}}

				[[Template:T2]]:
				{{T3|{{{1}}}}}

				expand T1 時，會不斷重複 convert_parameter( {{{1|}}} ) 。

				</code>
				 */
				return;
			}

			have_template_parameters = true;
			var value = token[0];
			if (typeof value !== 'string') {
				// e.g., `{{{{{{foo}}}}}}`, `{{{ {{{parameter_name}}} | ... }}}`
				has_complex_parameter_name = true;
				// Skip this parameter token
				return;
			}
			// console.log(parsed && token.toString());
			// 取決於參數的定義性
			// https://en.wikipedia.org/wiki/Help:Conditional_expressions
			if (value in parameters) {
				// 先將 parsed 充作 parent 使用。
				var parsed_parameter = token;
				// 預防循環參照。
				// e.g., parameters[1] = `{{{1}}}`
				while (parsed_parameter = parsed_parameter.parent) {
					// console.trace(parsed);
					if (parsed_parameter.parameter_NO === value)
						return;
				}

				// .toString(): 避免污染原 parameter。
				parsed_parameter = parameters[value].toString();
				if (template_caller && template_caller.template_caller) {
					parsed_parameter = convert_parameter(parsed_parameter,
							template_caller.template_caller, options);
				}
				parsed_parameter = wiki_API.parse(parsed_parameter, options);
				if (Array.isArray(parsed_parameter)) {
					// 預防循環參照。
					parsed_parameter.parameter_NO = value;
					for_each_subelement.call(parsed_parameter,
					//
					function(token) {
						if (token.type === 'parameter') {
							// 預防循環參照。
							token.from_parameter_NO = value;
							parsed_parameter.has_inner_parameter = true;
						}
					}, {
						// for convert_parameter()
						add_index : 'all'
					});
				}
				// console.trace(parsed);

				if (!options.force_convert_parameter
						&& parsed_parameter.has_inner_parameter
						&& session.is_namespace(options.transclusion_from_page,
								'template')) {
					need_convert_parameter_again = true;
					return;
				}

				return parsed_parameter;
			}

			if (token.length < 2) {
				// e.g., `{{{1}}}` without parameter 1, return `{{{1}}}` itself.
				return;
			}

			token = token[1];
			if (typeof token === 'string') {
				// 經過解析，替代數值為無特殊作用之 plain text。
			} else {
				// incase token.type === 'parameter', itself is a parameter
				// set_shell(token[1])
				token = [ token ];

				token = convert_parameter(token, parameters, options);
				if (token.length === 1
						&& (!token.type || token.type === 'plain')) {
					token = token[0];
				}
			}
			if (/subst:/i.test(token))
				need_re_parse = true;
			return token;
		}, {
			modify : true
		});

		if (need_re_parse) {
			// e.g., `{{ {{{|safesubst:}}}ifsubst||}}`
			parsed = wiki_API.parse(parsed.toString(), options);
		}

		// console.trace([ has_complex_parameter_name, parsed.toString() ]);
		if (has_complex_parameter_name) {
			has_complex_parameter_name = parsed.toString();
			if (!wikitext || wikitext !== has_complex_parameter_name) {
				// Re-parse again
				parsed = convert_parameter(has_complex_parameter_name,
						parameters, options);
				return parsed;
			}
			if (wikitext) {
				// assert: wikitext === has_complex_parameter_name
				parsed.has_complex_parameter_name = true;
			}
		}

		if (have_template_parameters)
			parsed.have_template_parameters = true;
		if (need_convert_parameter_again)
			parsed.need_convert_parameter_again = true;

		// console.trace([ has_complex_parameter_name, parsed.toString() ]);
		return parsed;
	}

	// @inner
	function evaluate_magic_word_function(token, options, template_depth_now) {
		// assert: token.type === 'magic_word_function'

		// console.trace(token);

		if (options.mode === 'PST' && !token.need_subst && !(token.name in {
			'#expr' : true,
			'#switch' : true,
			'#time' : true,
			// 計算性質的 magic words。
			LC : true,
			UC : true,

			// [[User:Cewbot/log/20260422/subst_allowlist]] but should use
			// token.need_subst
			// e.g., [[Template:Uw-ai1]] of 20260422
			// REVISIONUSER : true,
			// e.g., [[Template:Uw-disruptive1]] of 20260422
			// BASEPAGENAME : true,

			// 這些魔術字在 PST 模式下，就算超過 options.max_template_depth 也仍然會被解析。
			'#invoke' : true,
			SUBST : true,
			SAFESUBST : true
		}) && !token.name.startsWith('REVISION')
				&& !token.name.startsWith('#if')) {
			return;
		}

		// show_stack_length(token);
		token = evaluate_parser_function_token.call(token, options,
				template_depth_now);

		function check_wiki_error(token) {
			if (wiki_API.wiki_error.has_error(token)) {
				return token.toString();
			}
			return token;
		}

		if (library_namespace.is_thenable(token)) {
			return token.then(check_wiki_error);
		}
		return check_wiki_error(token);
	}

	function set_shell(parsed) {
		// assert: wiki_API.is_parsed_element(parsed)
		if (parsed.type !== 'plain') {
			parsed = [ parsed ];
			parsed.has_shell = true;
		}

		return parsed;
	}

	/**
	 * 演算 wikitext 中的所有 magic word。
	 * 
	 * @param {Array}parsed
	 *            要演算的 wiki code。
	 * @param {Object}[options]
	 *            附加參數/設定選擇性/特殊功能與選項。
	 * @param {Number}[template_depth_now]
	 *            expansion depth now. 當前迭代呼叫層數。
	 * @returns {Array} 演算過的 wiki code。
	 */
	function evaluate_parsed(parsed, options, template_depth_now) {
		if (!parsed)
			return parsed === undefined ? '' : /* 0 || '' */parsed;

		if (parsed.template_depth_now >= 1
				&& parsed.template_depth_now !== template_depth_now) {
			library_namespace
					.warn('evaluate_parsed: template_depth_now mismatch: '
							+ parsed.template_depth_now + ' !== '
							+ template_depth_now);
		}

		if (parsed.evaluate) {
			return parsed.evaluate(options, template_depth_now);
		}

		// Error.stackTraceLimit = Infinity;
		// console.trace([ parsed.toString(), parsed ]);
		// Error.stackTraceLimit = 10;
		parsed = set_shell(parsed);

		parsed = convert_parameter(parsed, options.template_token_called,
				options);
		// 已轉換過參數，避免後續解析重新 call convert_parameter()。
		options = library_namespace.new_options(options);
		// 還有用處，因此不 delete options.template_token_called;
		options.latest_template_token_expanded = options.template_token_called;

		// console.trace([ parsed.toString(), template_depth_now ]);
		var promise = for_each_subelement.call(parsed, 'magic_word_function',
		//
		function(token) {
			var _token = evaluate_magic_word_function(token, options,
					template_depth_now);
			if (false && typeof _token === 'string') {
				_token = wiki_API.parse(_token, options);
			}

			function get_braces_diff(token) {
				token = String(token);
				token = token.replace_till_stable(/{{{[^{}]+}}}/g, '')
						.replace_till_stable(/{{[^{}]+}}/g, '');
				if (token.length > 500)
					return;
				return token.replace(/}}/g, '').length
						- token.replace(/{{/g, '').length;
			}

			function show_string(string) {
				string = String(token);
				var length = string.length;
				if (length < 400)
					return string;
				return string.slice(0, 400) + '...(more ' + (length - 400)
						+ ')';
			}

			var _token_braces_diff = get_braces_diff(_token);
			var token_braces_diff;
			if (_token_braces_diff && _token_braces_diff
			//
			!== (token_braces_diff = get_braces_diff(token))) {
				library_namespace.error('evaluate_parsed: '
						+ 'Perhaps bad converting: ' + token_braces_diff + '→'
						+ _token_braces_diff + ' \n' + show_string(token)
						+ '\n→\n' + show_string(_token));
			}
			return _token;
		}, {
			modify : true
		});

		function return_parsed() {
			if (Array.isArray(parsed)) {
				if (options.need_convert_parameter_again) {
					options = library_namespace.new_options(options);
					options.force_convert_parameter = true;
					parsed = convert_parameter(parsed,
							options.template_token_called, options);
				}

				parsed.template_depth_now = template_depth_now;
			}
			return parsed;
		}

		// Error.stackTraceLimit = Infinity;
		// console.trace([ parsed.toString(), parsed, promise ]);
		// Error.stackTraceLimit = 10;
		return library_namespace.is_thenable(promise)
		//
		? promise.then(return_parsed) : return_parsed();
	}

	function template_preprocessor(wikitext, options) {
		if (!wikitext.match) {
			console.trace(wikitext);
		}

		var matched = wikitext
		// 優先權高低: <onlyinclude> → <nowiki> → <noinclude>, <includeonly>
		// [[mw:Transclusion#Partial transclusion markup]]
		.match(/<onlyinclude(\s[^<>]*)?>[\s\S]*?<\/onlyinclude>/g);
		if (matched) {
			// 只有被<onlyinclude>和</onlyinclude>包含的文字才出現在呼叫模板的頁面中，模板的其他內容不出現在呼叫模板的頁面中。
			wikitext = matched.join('').replace(/<onlyinclude(\/|\s[^<>]*)?>/g,
					'').replace(/<\/onlyinclude>/g, '');
		}

		var parsed = wiki_API.parser(wikitext, options).parse();
		// console.trace(wikitext);
		parsed.each('tag_single', function(token) {
			if (token.tag === 'noinclude') {
				// Allow `<noinclude />`
				return '';
			}
		}, {
			modify : true
		});
		parsed.each('tag', function(token) {
			if (token.tag === 'noinclude')
				return '';
			if (token.tag === 'includeonly')
				return wiki_API.parse(token.join(''), options);
		}, {
			modify : true
		});
		wikitext = parsed.toString();
		// console.trace(wikitext);

		return wikitext;
	}

	function generate_expand_template_function(transclusion_config) {
		// 利用語境 context。
		return function general_expand_template(options, template_depth_now) {
			// console.trace(transclusion_config);
			transclusion_config.usage_times++;
			var wikitext = transclusion_config.simplified_template_wikitext;
			// console.trace(transclusion_config);
			if (!transclusion_config.need_evaluate)
				return wikitext;

			// Keep transclusion_config.page_data for
			// options.detect_user_and_date_using_template
			options = Object.assign(Object.clone(options), transclusion_config);

			return simplify_transclusion(wikitext, this, options,
			// template_depth_now + 1: 在執行本函數時，實際上已多 expand 一次。
			template_depth_now + 1);
		};
	}

	/**
	 * 模板嵌套模板的最大遞歸深度。
	 * 
	 * @type Number
	 * 
	 * @see https://www.mediawiki.org/wiki/Manual:$wgMaxTemplateDepth
	 */
	var DEFAULT_MAX_TEMPLATE_DEPTH = 4;

	/**
	 * 演算/簡化要 transclusion 的模板 wikitext。
	 * 
	 * @param {String}wikitext
	 *            模板 wikitext。
	 * @param {Array}template_token_called
	 *            正呼叫此模板的 template token。 The template token being called.
	 *            called via template. template caller.
	 * @param {Object}[options]
	 *            附加參數/設定選擇性/特殊功能與選項。
	 * @param {Number}[template_depth_now]
	 *            expansion depth now. 當前迭代呼叫層數。
	 * 
	 * @returns {Promise|Array} 簡化過且解析過的 wiki syntax。
	 */
	function simplify_transclusion(wikitext, template_token_called, options,
			template_depth_now) {
		options = library_namespace.setup_options(options);
		if ('test inplace_reparse_element') {
			// wiki_API.inplace_reparse_element(template_token_called, options);
		}

		// console.trace(template_token_called);
		// console.trace(template_token_called[0].toString(),
		// options.max_template_depth);
		var parameters = template_token_called.parameters;
		var page_data, transclusion_config;
		if (wiki_API.is_page_data(wikitext)) {
			page_data = wikitext;
			wikitext = wiki_API.content_of(page_data);
		} else if (options.page_data) {
			// page_data = options.page_data;
		}
		wikitext = template_preprocessor(wikitext, options);
		if (!wikitext)
			return wikitext;

		// Error.stackTraceLimit = Infinity;
		// console.trace(wikitext);
		// Error.stackTraceLimit = 10;
		var parsed;
		if (options.mode === 'PST') {
			// https://www.mediawiki.org/wiki/Help:Pre-save_transform
			// 不先處理 {{|safesubst:}}}
			parsed = wiki_API.parse(wikitext, options);
		} else {
			// 當 parser 有問題時，可能造成 inplace_reparse_element: token.type:
			// transclusion⭢plain
			parsed = convert_parameter(wikitext, template_token_called, options);
		}
		var need_convert_parameter_again = parsed.need_convert_parameter_again;
		// console.trace(page_data);
		if (page_data) {
			// cache template code
			var session = wiki_API.session_of_options(options);
			// 只在第一次執行時(!!page_data=true)顯示訊息。
			options = Object.assign({
				show_NYI_message : true,
				transclusion_from_page : page_data
			}, options);
			if (session) {
				var template_name = session
						.remove_namespace(page_data, options);
				// delete page_data.revisions;
				// console.trace(page_data);
				transclusion_config = {
					title : page_data.title,
					// page_data : options.detect_user_and_date_via_content &&
					// page_data,
					need_evaluate : parsed.have_template_parameters,
					// cache simplified wikitext
					simplified_template_wikitext : wikitext,
					// 引用次數
					usage_times : 1,
					fetch_date : Date.now()
				};
				// console.trace(page_data.title, wiki_API.template_functions);
				if (wiki_API.template_functions) {
					wiki_API.template_functions.set_proto_properties(
					//
					template_name, {
						expand :
						//
						generate_expand_template_function(transclusion_config)
					}, options);
				} else {
					library_namespace.debug(
					//
					'建議 include application.net.wiki.template_functions', 1,
							'simplify_transclusion');
				}
				if (transclusion_config.need_evaluate)
					transclusion_config = null;
			}
		}
		wikitext = parsed.toString();
		// console.trace([ wikitext, page_data ]);

		if (!template_depth_now)
			template_depth_now = 0;

		// 避免不解析模板。
		// e.g., "=={{USA}} USA=="
		delete options.target_array;

		// 重新轉成 wikitext 再 parse() 會丟失 .parameter_NO, .from_parameter_NO。
		parsed = wiki_API.parser(wikitext, options).parse();

		if (parsed.length === 1 && typeof parsed[0] === 'string'
				&& parsed[0].includes('{{')) {
			library_namespace.warn('simplify_transclusion: ' + 'Cannot parse '
					+ JSON.stringify(wikitext));
			// console.trace(wikitext);
			// console.trace(options);
			console.trace(Object.keys(options));
			// console.trace(parsed);
			// console.trace(wiki_API.parse(wikitext, options));
		}

		if (options.template_token_called !== template_token_called) {
			// 多次嵌套時，template_token_called 可能已被 convert_parameter()過，
			// 必須更新 template_token_called.parameters。
			// e.g., [[Template:Uw-blockindef]] 嵌套 [[Template:Uw-block]]
			if (false
			// && options.template_token_called)
			&& String(template_token_called).includes(
			// `node 20201008.fix_anchor.js use_language=en "check_page=Ayan
			// (film)"`
			'{{round|{{#expr:{{inflation|IN|80E7|2009<!--')
					&& options.template_token_called) {
				console.trace([ String(options.template_token_called),
						String(template_token_called) ]);
			}

			wiki_API.inplace_reparse_element(template_token_called, options);
			options = library_namespace.new_options(options);
			// 紀錄正呼叫的 template token。
			options.template_token_called = template_token_called;
		}

		/**
		 * TODO:<code>

		parse 嵌入section內文 [[mw:Extension:Labeled Section Transclusion#Transclude the introduction]]:
		{{#lsth:page_title|section begin in wikitext|section end in wikitext}}, {{#section-h:page_title}} 語意上相當於 {{page_title#section}}。如果有多個相同名稱的section，僅轉換第一個。The matching is case insensitive
		TODO: parse <section begin=chapter1 />, {{#lst:page_title|section begin|section end}}, {{#lstx:page_title|section|replacement_text}}
		@see [[w:en:Template:Excerpt]]

		</code>
		 */
		// [[mw:Help:Substitution]]
		// {{subst:FULLPAGENAME}} {{safesubst:FULLPAGENAME}}
		var promise = parsed.each('magic_word_function', function(token) {
			if (token.name !== 'SAFESUBST' && token.name !== 'SUBST') {
				if (transclusion_config && !transclusion_config.need_evaluate) {
					transclusion_config.need_evaluate = true;
					transclusion_config = null;
				}
				return;
			}

			// token = evaluate_parsed(token, options, template_depth_now);
			var wikitext = token.toString().replace(/^({{)[^:]+:/, '$1');
			var _parsed = wiki_API.parse(wikitext, options);
			if (false && template_depth_now >= (options.max_template_depth
			// ↑ false: subst 無視 max_template_depth，都會展開。
			|| DEFAULT_MAX_TEMPLATE_DEPTH)) {
				_parsed = null;
			}
			if (!_parsed || _parsed.type !== 'transclusion'
			//
			&& (_parsed.type !== 'magic_word_function'
			//
			|| options.mode !== 'PST')) {
				// `page_data ?`: 為了維持cache與第一次執行的輸出相同。
				// 例如在 `await CeL.wiki.expand_transclusion(
				// '{{Namespace detect|main=Article text}}')`
				return page_data ? token : _parsed;
			}

			// e.g., [[Template:Uw-disruptive1]]
			// of [[User:Cewbot/log/20260422/subst allowlist]]
			_parsed.need_subst = true;
			// expand template
			_parsed = expand_transclusion(_parsed,
			//
			_parsed.type === 'transclusion' ? Object.assign(Object
					.clone(options), {
				// 在原模板中的錨點。 for options.detect_user_and_date_via_content
				// page_anchor : detect_user_and_date_via_content &&
				// _parsed.name === 'REVISIONUSER' && token,

				// caller
				template_token_called
				// _parsed 會被展開。
				: _parsed.type === 'transclusion' ? _parsed
				// convert_parameter(_parsed.toString(), parameters, options)
				: template_token_called
			}) : options
			// , template_depth_now
			);
			return _parsed;
		}, {
			modify : true
		});

		function resolve_magic_word_function() {
			var wikitext = parsed.toString();
			// console.trace([ wikitext, page_data ]);
			parsed = wiki_API.parser(wikitext, options).parse();
			if (/{{/.test(parsed)) {
				// console.trace(page_data && page_data.title || wikitext);
			}
			if (need_convert_parameter_again) {
				options = library_namespace.new_options(options);
				options.need_convert_parameter_again = true;
			}
			// parsed.template_caller = template_token_called;
			var promise = evaluate_parsed(parsed, options, template_depth_now);
			// console.trace([ promise ]);
			if (!promise)
				promise = parsed;
			if (Array.isArray(promise)) {
				// Set in evaluate_parsed()
				// promise.template_depth_now = template_depth_now;
				parsed.template_caller = template_token_called;
			}
			return promise;
		}

		if (promise)
			return promise.then(resolve_magic_word_function);

		return resolve_magic_word_function();
	}

	// 循環展開模板節點。
	// 可考慮是否採用 CeL.wiki.wikitext_to_plain_text()
	function repeatedly_expand_template_token(token, options,
			template_depth_now) {
		options = library_namespace.setup_options(options);

		template_depth_now = get_template_depth_now_of_token(token,
				template_depth_now, options);

		while (token && token.type === 'transclusion') {
			if (typeof token.expand !== 'function') {
				if (wiki_API.template_functions) {
					// console.trace(options);
					wiki_API.template_functions.adapt_function(token, null,
							null, options);
					// console.trace([ token, token.expand, options ]);
				} else {
					library_namespace.debug(
					//
					'建議 include application.net.wiki.template_functions', 1,
							'repeatedly_expand_template_token');
				}
				if (typeof token.expand !== 'function') {
					break;
				}
			}

			if (template_depth_now >= (options.max_template_depth || DEFAULT_MAX_TEMPLATE_DEPTH)) {
				break;
			}

			// console.trace(token);
			// console.trace(options);
			// expand template, .expand_template(), .to_wikitext()
			// https://www.mediawiki.org/w/api.php?action=help&modules=expandtemplates
			var promise;
			try {
				promise = token.expand(options, template_depth_now);
			} catch (e) {
				// 當 token.expand() 尚未實作時，可丟出 new Error('NYI')。
				if (e && /NYI/.test(e.message)) {
					library_namespace.error(e);
				}
				// other error
				break;
			}
			template_depth_now++;
			if (library_namespace.is_thenable(promise)) {
				// e.g., general_expand_template()
				if (options && options.allow_promise) {
					return promise.then(function(token) {
						// console.log([ token, options ]);
						// console.trace(token.toString());
						token = repeatedly_expand_template_token(token,
								options, template_depth_now);
						// 不必再設定 template_depth_now，因為 template_depth_now 已不再使用。
						if (false) {
							template_depth_now = token.template_depth_now
									|| template_depth_now;
						}
						return token;
					});
				}
				library_namespace
						.error('repeatedly_expand_template_token: '
								+ 'Using async function + options.allow_promise to expand: '
								+ token);
				// Error.stackTraceLimit = Infinity;
				// console.trace(token);
				// delete token.expand;
				break;
			}

			if (token.expand.incomplete) {
				// e.g., @
				// CeL.application.net.wiki.template_functions.general_functions

				// 生成未完全實作的註解。
				promise = '<!-- Incomplete expansion of '
						+ token.page_title
						+ (typeof token.expand.incomplete === 'string' ? ': '
								+ token.expand.incomplete : '') + ' -->'
						+ promise;
				// console.trace(promise);
			}

			// console.trace(promise);

			if (false) {
				token = expand_transclusion(promise.toString(),
				// 不用 wiki_API.parse() 以容許 token.expand() 回傳 templates。
				Object.assign(Object.clone(options), {
					// caller
					template_token_called : token
				}), template_depth_now);

			} else {
				promise = promise.toString();
				if (promise.includes('{{{')) {
					// 容許 token.expand() 回傳 templates。
					promise = convert_parameter(promise, token, options);
					// 警告: convert_parameter() 不會改變 token.parameters，因此可能需要
					// re-parse。
					promise = promise.toString();
				}
				// re-parse
				token = wiki_API.parse(promise, options);
			}
		}

		if (Array.isArray(token))
			token.template_depth_now = template_depth_now;
		return token;
	}

	// @inner
	function get_template_depth_now_of_token(token, template_depth_now, options) {
		if (false) {
			// method 1
			token = wiki_API.parse.token_is_children_of(token,
					function(_token) {
						return _token.template_depth_now >= 0;
					}, true);
			return token && token.template_depth_now;
		}

		// --------------------------------------

		if (false && template_depth_now >= options
				&& options.max_template_depth) {
			return true;
		}

		while (token) {
			var template_depth_now_of_token = token.template_depth_now;
			// (undefined >= 0) === false
			if (template_depth_now_of_token >= 0) {
				return Math.max(template_depth_now_of_token,
						template_depth_now || 0);
			}
			token = token.parent;
		}

		return template_depth_now > 0 ? template_depth_now : options
				&& options.template_depth_now || 0;
	}

	function get_user_and_date(token, options) {
		var first_user_name, user_name, date;
		// 偵測簽名。
		// @see routine/20170515.signature_check.js
		for (var index = token.index + 1, parent = token.parent; parent; index++) {
			while (parent && index >= parent.length) {
				index = parent.index + 1;
				parent = parent.parent;
			}
			if (!parent)
				break;

			var node = parent[index];
			if (typeof node === 'string') {
				if (node.includes('\n\n')) {
					// 進入下個段落。
					break;
				}
			} else if (node.type in {
				pre : true,
				section_title : true
			}) {
				break;
			}

			node = node.toString();
			user_name = wiki_API.parse.user(node) || user_name;
			first_user_name = first_user_name || user_name;
			date = date || wiki_API.parse.date(node, options);
			if (user_name && date) {
				break;
			}
		}

		if (!date) {
			user_name = first_user_name;
		}

		if (user_name || date) {
			return {
				user_name : user_name,
				date : date
			};
		}
	}

	/**
	 * 展開 template wikitext。僅能提供簡單的演算功能，但提供 cache，不必每次從伺服器重新取得嵌入的頁面。 類似
	 * wiki_API_expandtemplates() try_to_expand_templates 。 可考慮是否採用
	 * CeL.wiki.wikitext_to_plain_text()
	 * 
	 * 使用上注意: 可能設定過 .skip_inner_traversal，之後執行 .each() 必須重新 parse。
	 * 
	 * 使用上注意: 應設定 options[KEY_on_page_title_option]
	 * 
	 * @param {String}wikitext
	 *            模板 wikitext。
	 * @param {Object}[options]
	 *            附加參數/設定選擇性/特殊功能與選項。
	 * @param {Number}[template_depth_now]
	 *            expansion depth now. 當前迭代呼叫層數。
	 * @returns
	 * 
	 * @see [[Special:ExpandTemplates]]
	 */
	function expand_transclusion(wikitext, options, template_depth_now) {
		if (!wikitext)
			return wikitext;

		if (library_namespace.is_thenable(wikitext)) {
			return wikitext.then(function(wikitext) {
				return expand_transclusion(wikitext, options,
						template_depth_now);
			});
		}

		var parsed;
		if (typeof options === 'string') {
			// temp
			parsed = options;
			options = {
				// options.allow_thenable
				allow_promise : true,
				set_not_evaluated : true
			};
			options[KEY_on_page_title_option] = parsed;
		} else {
			// .new_options(): 會設定 options.elements_not_evaluated，避免污染。
			options = Object.assign({
				allow_promise : true,
				set_not_evaluated : true
			}, options);
		}

		if (Array.isArray(wikitext)) {
			parsed = set_shell(wikitext);
			// console.trace(parsed);
		} else {
			parsed = wiki_API.parser(wikitext, options).parse();
			if (!options[KEY_on_page_title_option]
					&& wiki_API.is_page_data(wikitext)) {
				options[KEY_on_page_title_option] = wikitext;
			}
		}

		// console.trace(parsed, options);
		parsed = convert_parameter(parsed, options.template_token_called,
				options);

		if (!template_depth_now)
			template_depth_now = 0;

		var session = wiki_API.session_of_options(options);
		// console.trace(parsed);
		// Error.stackTraceLimit = Infinity;
		// console.trace(parsed.toString());
		// Error.stackTraceLimit = 10;
		var promise = for_each_subelement.call(parsed, 'transclusion',
		//
		function(token) {
			if (options.expand_transclusion_filter
					&& !options.expand_transclusion_filter(token)) {
				return;
			}

			// Error.stackTraceLimit = Infinity;
			// console.trace(token);
			var expanded_token = repeatedly_expand_template_token(token,
					options, template_depth_now);

			var eligible = !options.filter_template_to_be_expanded
					|| options.filter_template_to_be_expanded(
							set_shell(expanded_token), options);

			if (!eligible) {
				if (Array.isArray(token)) {
					token.template_depth_now = get_template_depth_now_of_token(
							token, template_depth_now, options);
				}
				return token;
			}

			if (false && 'test inplace_reparse_element')
				wiki_API.inplace_reparse_element(token, options);
			if (false && 'test inplace_reparse_element')
				wiki_API.inplace_reparse_element(eligible, options);
			// Error.stackTraceLimit = 10;
			if (!expanded_token)
				return expanded_token;

			if (expanded_token.type !== 'transclusion') {
				if (expanded_token.type === 'magic_word_function') {
					// e.g., {{safesubst:delink}}
					// {{#invoke:}}
					expanded_token.template_token_called = token;
				}
				return expanded_token;
			}

			expanded_token = expand_template_name(expanded_token);
			if (library_namespace.is_thenable(expanded_token)) {
				return expanded_token.then(fetch_and_resolve_template);
			}

			if (false && 'test inplace_reparse_element')
				wiki_API.inplace_reparse_element(token, options);
			if (false && 'test inplace_reparse_element')
				wiki_API.inplace_reparse_element(eligible, options);
			return fetch_and_resolve_template(expanded_token);
		}, {
			// for get_template_depth_now_of_token(token)
			add_index : 'all',
			modify : true
		});

		function expand_template_name(token) {
			// console.trace(token[0]);
			var template_name = token[0].toString();
			var promise = expand_transclusion(typeof token[0] === 'string'
			// for "/header", token.page_title !== token[0].toString()
			&& /^\//.test(token.name) ? token.page_title : token[0], options,
					template_depth_now);
			if (!library_namespace.is_thenable(promise)) {
				if (false) {
					Error.stackTraceLimit = Infinity;
					console.trace([ token, token[0], token[0].toString(),
							template_name, promise ]);
					Error.stackTraceLimit = 10;
				}
				if (template_name !== token[0].toString()) {
					token[0] = promise;
					// console.trace('re-parse ' + token[0]);
					token = wiki_API.parse(token.toString(), options);
					token = repeatedly_expand_template_token(token, options,
							template_depth_now);
					if (token.length === 1
							&& (!token.type || token.type === 'plain'))
						token = token[0];
					// console.trace(token);
				}
				return token;
			}

			// e.g., `{{ {{t|a|b}}|b|d}}`
			return promise.then(function(template_name) {
				var _token = wiki_API.parse('{{' + template_name + '}}',
						options);
				// console.trace(_token);
				token[0] = _token[0];
				token.page_title = _token.page_title;
				return expand_template_name(token);
			});
		}

		function fetch_and_resolve_template(token) {
			if (!token || token.type !== 'transclusion') {
				// Error.stackTraceLimit = Infinity;
				// console.trace(token);
				// Error.stackTraceLimit = 10;
				return token;
			}
			if (false) {
				console.trace(token);
				var some_sub_token_not_evaluated;
				for_each_subelement.call(token, 'magic_word_function',
				//
				function(magic_word_function) {
					if (magic_word_function.not_evaluated) {
						some_sub_token_not_evaluated = true;
						return for_each_subelement.exit;
					}
				});
				console.trace(some_sub_token_not_evaluated);
			}
			var page_title = token.page_title && token.page_title.toString();
			// @see PATTERN_page_name @ CeL.application.net.wiki.namespace
			if (is_invalid_page_title(page_title)) {
				library_namespace.warn('fetch_and_resolve_template: '
						+ 'Invalid page title ' + JSON.stringify(page_title)
						+ ', cannot expand ' + token);
				// Error.stackTraceLimit = Infinity;
				// console.trace(token);
				// Error.stackTraceLimit = 10;
				return token;
			}

			var max_template_depth = options.max_template_depth
					|| DEFAULT_MAX_TEMPLATE_DEPTH;
			if (!token.need_subst
					// ↑ subst 無視 max_template_depth，都會展開。
					&& get_template_depth_now_of_token(token,
							template_depth_now, options) >= max_template_depth
					&& (!options.ignore_template_depth_limit || options
							.ignore_template_depth_limit(token))) {
				library_namespace.debug('已達最大層數 ' + max_template_depth
						+ '，不再展開: ' + token, 2, 'fetch_and_resolve_template');
				return token;
			}

			if (false && 'test inplace_reparse_element')
				wiki_API.inplace_reparse_element(token, options);
			return new Promise(function(resolve, reject) {
				function check_template_data(page_data, error) {
					if (error) {
						library_namespace.error(
						// e.g. 頁面不存在，不做更改。
						'fetch_and_resolve_template.check_template_data: '
								+ wiki_API.title_link_of(page_title) + ': '
								+ error);
						reject(error);
						return;
					}

					if (false) {
						console.log(options.abnormal_page_cache);
						console.log(stack);
						console.trace(new Date().toISOString() + ' 解析並登記模板資料: '
								+ wiki_API.title_link_of(page_title) + '。');
					}
					var _options = Object.assign({
						ignore_reparse_type_mismatch : true,
						set_not_evaluated : true
					}, options, {
						elements_not_evaluated : []
					});
					var parsed = simplify_transclusion(page_data, token,
							_options,
							// 當前迭代呼叫層數 = template_depth_now + 1: 已經
							// `session.page()`
							// 展開過一次。
							template_depth_now + 1);

					if (!library_namespace.is_thenable(parsed)) {
						check_invoke.call(_options, parsed);
						return;
					}

					parsed.then(function(parsed) {
						// page_data = null;
						return parsed;
					}).then(check_invoke.bind(_options));
				}

				function check_invoke(parsed) {
					var eligible, _options = this;
					if (!library_namespace.is_empty_object(token.parameters)
					//
					&& _options.elements_not_evaluated.some(function(_token) {
						if (// _token.type === 'magic_word_function' &&
						_token.name === '#invoke') {
							token.not_evaluated = _token.not_evaluated
							//
							|| 'Cannot evaluate ' + _token;
							library_namespace.debug(token
							//
							+ '展開後有無法演算的模組' + _token + '，保留模板不展開以防丟失參數。'
							//
							, 3, 'fetch_and_resolve_template');
							return true;
						}
					})) {
						// assert: eligible === undefined
						// eligible = false;
					} else {
						eligible = !options.filter_template_to_be_expanded
								|| options.filter_template_to_be_expanded(
										parsed, options);
					}
					// 釋放記憶體。
					_options = null;

					// console.trace(parsed, eligible);
					if (!library_namespace.is_thenable(eligible)) {
						check_eligible.call(parsed, eligible);
						return;
					}

					eligible.then(check_eligible.bind(parsed));
				}

				function check_eligible(eligible) {
					var parsed = this;
					if (!eligible) {
						library_namespace.debug(
						//
						wiki_API.title_link_of(page_title)
						//
						+ ' has element that should not be substituted.'
						//
						+ ' Skip it.', 3, 'fetch_and_resolve_template');

						parsed = token;
						parsed.skip_inner_traversal = true;
						// resolve(parsed);
						// return;
					}

					if (parsed.template_depth_now
					//
					>= (options.max_template_depth
					//
					|| DEFAULT_MAX_TEMPLATE_DEPTH)) {
						parsed.skip_inner_traversal = true;
						// resolve(parsed);
						// return;
					}

					resolve(parsed);
				}

				/**
				 * 單單只要 expand template 的話，可以不必取得頁面內容，而是採用
				 * action=expandtemplates 或 action=compare 。
				 * 
				 * action=compare 可參考 function subst_template() @ wikibot/replace/replace_tool.js
				 * 
				 * @see https://www.mediawiki.org/wiki/API:Expandtemplates
				 */

				// var session = wiki_API.session_of_options(options);
				var page_options = Object.assign({
					redirects : 1
				}, options);

				if (!session) {
					if (wiki_API.is_namespace(page_title, 'main')) {
						page_title = wiki_API.to_namespace(page_title,
								'Template');
					}
					wiki_API.page(page_title,
					//
					check_template_data, page_options);
					return;
				}

				if (session.is_namespace(page_title, 'main')) {
					page_title = session.to_namespace(page_title, 'Template');
				}
				// console.trace(page_title);

				// 盡量避免網路操作。
				if (!session.templates_now_fetching)
					session.templates_now_fetching = Object.create(null);
				if (page_title in session.templates_now_fetching) {
					session.templates_now_fetching[page_title]
					//
					.push(check_template_data);
					if (false) {
						console.trace([ session.templates_now_fetching
						//
						[page_title].length, page_title ]);
					}
					return;
				}
				session.templates_now_fetching[page_title]
				//
				= [ check_template_data ];

				if (false) {
					console.trace(page_title);
					Error.stackTraceLimit = Infinity;
					console.trace([ session.running, session.actions.length,
					//
					session.actions[
					//
					wiki_API.KEY_waiting_callback_result_relying_on_this] ]);
					Error.stackTraceLimit = 10;
				}
				library_namespace.log_temporary('fetch_and_resolve_template: '
						+ wiki_API.title_link_of(page_title));
				// Error.stackTraceLimit = Infinity;
				// console.trace(page_title);
				session.register_redirects(page_title,
				//
				function(page_data, error) {
					// console.trace([ page_data, page_title, error ]);
					session.page(page_data || page_title, function(page_data,
							error) {
						// console.trace([ page_data, page_title, error ]);
						var check_template_data_list
						//
						= session.templates_now_fetching[page_title];
						delete session.templates_now_fetching[page_title];
						check_template_data_list.forEach(function(
								check_template_data) {
							check_template_data(page_data, error);
							try {
								// check_template_data(page_data, error);
							} catch (e) {
								library_namespace.error(
								//
								'fetch_and_resolve_template: '
										+ wiki_API.title_link_of(page_title)
										+ ': ' + e);
								// console.trace(token.toString());
								// throw e;
							}
						});
					}, page_options);
				}, Object.assign({
					// namespace : 'Template',
					no_message : true
				}, options));
				// Error.stackTraceLimit = 10;
			});
		}

		function return_evaluated() {
			// console.trace(parsed.toString());
			if (parsed.has_shell)
				parsed = parsed[0];
			parsed = evaluate_parsed(parsed, options,
			/**
			 * <code>

			e.g., `node 20201008.fix_anchor.js use_language=en　"check_page=2026 FIFA U-17 World Cup"`
			get 'p{{ safesubst:#if:|1|2}}'
			而 {{p2}} → {{{2}}} 會獲得 '{{ safesubst:p{{ safesubst:#if:|1|2}}| |}}'
			造成循環。

			</code>
			 */
			parsed.template_depth_now || template_depth_now);
			if (options.detect_user_and_date_using_template
					&& parsed.toString().includes('~~~')) {
				var user_and_date = get_user_and_date(
						options.detect_user_and_date_using_template, options);
				if (user_and_date.user_name) {
					user_and_date.user_name = '[[User:'
							+ user_and_date.user_name + '|'
							+ user_and_date.user_name + ']] ([[User talk:'
							+ user_and_date.user_name + '|talk]])';
				}
				if (user_and_date.date) {
					user_and_date.date = wiki_API.parse.date.to_String(
							user_and_date.date, options);
				}

				// 修正波浪簽名。
				for_each_subelement.call(parsed, function(token) {
					if (typeof token !== 'string') {
						if (token.type === 'comment'
						//
						|| token.tag === 'nowiki') {
							return for_each_subelement.skip_inner;
						}
						if (token.skip_inner_traversal)
							delete token.skip_inner_traversal;
						return;
					}

					return token.replace(/~{3,5}/g, function(all) {
						if (all.length === 4) {
							return user_and_date.user_name
									&& user_and_date.date
							//
							? user_and_date.user_name + ' '
									+ user_and_date.date
							//
							: '<!-- ' + all + ' -->';
						}
						if (all.length === 5) {
							return user_and_date.date
							//
							|| '<!-- ' + all + ' -->';
						}
						// assert: all.length === 3
						return user_and_date.user_name
						//
						|| '<!-- ' + all + ' -->';
					});
				}, {
					modify : true
				});
			}
			if (Array.isArray(parsed)) {
				// 已在 evaluate_parsed() 中設定好 .template_depth_now 。
				// parsed.template_depth_now = template_depth_now;
			}
			// console.trace(parsed.toString());

			return parsed;
		}

		// ------------------------------------------------

		// Error.stackTraceLimit = Infinity;
		// console.trace([promise, wikitext, wikitext.toString(),
		// wikitext.parent?.toString()]);
		// Error.stackTraceLimit = 10;
		if (!library_namespace.is_thenable(promise))
			return return_evaluated();

		promise = promise.then(return_evaluated);
		return promise;
	}

	// --------------------------------------------------------------------------------------------

	// @inner of eval_expr()
	function to_Number(number) {
		if (number === '.')
			return 0;

		number = number.toLowerCase();
		switch (number) {
		case 'pi':
			return Math.PI;
		case 'e':
			return Math.E;
		case 'nan':
			return 'NAN';
		}

		// '123.456.789e33' → '123.456e33'
		var _number = number.replace(/^([^.]*\.[^.]*)\.[\d.]*/, '$1');

		// TODO:
		// https://www.mediawiki.org/wiki/Manual:Expr_parser_function_syntax#Operators,_numbers,_and_constants
		if (isNaN(_number)) {
			if (/^\w+$/.test(_number)) {
				// https://translatewiki.net/wiki/MediaWiki:Pfunc_expr_unrecognised_word/en
				return new wiki_API.wiki_error([
				// gettext_config:{"id":"expression-error-unrecognized-word-$1"}
				'Expression error: Unrecognized word "%1".', number ]);
			}

			return new wiki_API.wiki_error([
			// gettext_config:{"id":"expression-error-unrecognized-punctuation-character-$1"}
			'Expression error: Unrecognized punctuation character "%1".',
					number ]);
		}

		_number = +_number;

		return _number;
	}

	// @inner of eval_expr()
	var Pfunc_TRUE = 1, Pfunc_FALSE = 0;

	// @inner of eval_expr()
	function _handle_binary_operations(all, _1, op, _2) {
		op = op.toLowerCase();
		if (op === 'e') {
			var number = +all;
			// console.trace([ all, number, _1, op, _2 ]);
			if (!isNaN(number))
				return number;
			// e.g., '{{#expr:6e(5-2)e-2}}'
			number = _2.match(/^([\d+\-.]+)(e[\d+\-]+)$/);
			if (number)
				return _1 * Math.pow(10, number[1]) + number[2];
			return _1 * Math.pow(10, _2);
		}

		_1 = to_Number(_1);
		if (_1 instanceof wiki_API.wiki_error)
			return _1;
		_2 = to_Number(_2);
		if (_2 instanceof wiki_API.wiki_error)
			return _2;

		// console.trace([ _1, op, _2 ]);
		switch (op) {
		case '+':
			return _1 + _2;
		case '-':
			return _1 - _2;
		case '*':
			return _1 * _2;
		case '/':
		case 'div':
			if (_2 === 0) {
				return new wiki_API.wiki_error([
				// gettext_config:{"id":"division-by-zero"}
				'Division by zero.' ]);
			}
			return _1 / _2;
		case 'mod':
			// 將兩數截斷為整數後的除法餘數。
			return Math.floor(_1) % Math.floor(_2);
		case 'fmod':
			return (_1 % _2).to_fixed();
		case '^':
			var power = Math.pow(_1, _2);
			return isNaN(power) ? 'NAN' : power;

		case 'round':
			var power = Math.pow(10, Math.trunc(_2));
			var is_negative = _1 < 0;
			if (is_negative)
				_1 = -_1;
			// https://developer.mozilla.org/zh-TW/docs/Web/JavaScript/Reference/Global_Objects/Math/round
			// giving a different result in the case of negative numbers
			// with a fractional part of exactly 0.5.
			_1 = Math.round((_1 * power).to_fixed()) / power;
			if (is_negative)
				_1 = -_1;
			return _1;

		case '>':
			return _1 > _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case '<':
			return _1 < _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case '>=':
			return _1 >= _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case '<=':
			return _1 <= _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case '=':
			return _1 === _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case '<>':
		case '!=':
			return _1 !== _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case 'and':
			return _1 && _2 ? Pfunc_TRUE : Pfunc_FALSE;
		case 'or':
			return _1 || _2 ? Pfunc_TRUE : Pfunc_FALSE;
		}

		throw new Error('二元運算符未定義，這不該發生，請聯絡函式庫作者: '
				+ [ all, _1, op, _2, expression ]);
	}

	// @inner of eval_expr()
	function handle_binary_operations(all, _1, op, _2) {
		var result = _handle_binary_operations(all, _1, op, _2);
		if (result instanceof wiki_API.wiki_error)
			return result;

		// preserve plus sign
		// e.g., '{{#expr:2+3*4}}'
		return /^\s*\+/.test(_1)
				&& (typeof result === 'number' ? result >= 0 : !/^\s*\+/
						.test(result)) ? '+' + result : result;
	}

	// @inner of eval_expr()
	function handle_unary_operations(all, op, number) {
		op = op.toLowerCase();
		number = to_Number(number);
		if (number instanceof wiki_API.wiki_error)
			return number;

		// console.trace([ op, number ]);
		if (/^[+\-]+$/.test(op)) {
			return (op.length - op.replace(/-/g, '').length) % 2 === 0
			// preserve plus sign
			// e.g., '{{#expr:(abs-2)+3}}'
			? '+' + number
			// e.g., "{{#expr:+-+-++-5}}"
			: -number;
		}

		switch (op) {
		case 'exp':
			return Math.exp(number);
		case 'ln':
			return Math.log(number);
		case 'abs':
			return Math.abs(number);
		case 'sqrt':
			if (!(number >= 0)) {
				return new wiki_API.wiki_error(
				// gettext_config:{"id":"in-$1-result-is-not-a-number"}
				[ 'In %1: Result is not a number.', op ]);
			}
			return Math.sqrt(number);
		case 'trunc':
			return Math.trunc(number);
		case 'floor':
			return Math.floor(number);
		case 'ceil':
			return Math.ceil(number);
		case 'sin':
			return Math.sin(number);
		case 'cos':
			return Math.cos(number);
		case 'tan':
			return Math.tan(number);
		case 'asin':
			return Math.asin(number);
		case 'acos':
			return Math.acos(number);
		case 'atan':
			return Math.atan(number);
		case 'not':
			return number ? Pfunc_FALSE : Pfunc_TRUE;
		}

		throw new Error('一元運算符未定義，這不該發生，請聯絡函式庫作者: '
				+ [ all, op, number, expression ]);
	}

	// @inner of eval_expr()
	// @see https://en.wikipedia.org/wiki/Order_of_operations
	var Pfunc_operations_queue = (function() {
		function generate_PATTERN_expr_operations(operations, operand_count) {
			return new RegExp((operand_count === 1 ? /(operations)\s*number/
			// assert: operand_count === 2
			: /number\s*(operations)\s*number/).source.replace('operations',
					operations).replace(/number/g, PATTERN_expr_number.source),
					'ig');
		}

		var PATTERN_expr_number = /([+\-]?(?:[\d.]+)(?:e[+\-]\d+)?|\.|(?:pi|e|NAN)(?!\s*[+\-\d\w]|$))/i;

		var PATTERN_expr_e_notation = generate_PATTERN_expr_operations('[eE]',
				2);
		var PATTERN_expr_floor = generate_PATTERN_expr_operations('floor', 1);
		var PATTERN_expr_power = generate_PATTERN_expr_operations(/\^/.source,
				2);
		// 乘 除 模除/餘數 multiplication and division
		var PATTERN_expr_multiply_divide = generate_PATTERN_expr_operations(
				'[*/]|div|mod|fmod', 2);
		// 加減
		var PATTERN_expr_plus_minus = generate_PATTERN_expr_operations('[+\-]',
				2);
		var PATTERN_expr_round = generate_PATTERN_expr_operations('round', 2);

		var
		// 其他的一元運算
		PATTERN_expr_unary_operations = generate_PATTERN_expr_operations(
				// [+\-]+|exp|ln|abs|sqrt|trunc|floor|ceil|sin|cos|tan|asin|acos|atan|not
				/[+\-]+|exp|ln|abs|sqrt|trunc|ceil|sin|cos|tan|asin|acos|atan|not/.source,
				1),
		// 其他的二元運算
		PATTERN_expr_binary_operations = generate_PATTERN_expr_operations(
		// [+\-*/^<>=eE]|[<>!]=|<>|and|or|div|mod|fmod|round
		/[<>=]|[<>!]=|<>/.source, 2),
		// 用括號框起來起來的數字。
		PATTERN_expr_bracketed_number = new RegExp(/\(\s*number\s*\)/.source
				.replace(/number/g, PATTERN_expr_number.source), 'g');

		var PATTERN_expr_and = generate_PATTERN_expr_operations('and', 2);
		var PATTERN_expr_or = generate_PATTERN_expr_operations('or', 2);

		return [
		// 四則運算的優先權: 先算括號
		[ PATTERN_expr_bracketed_number, '$1' ],
				[ PATTERN_expr_e_notation, handle_binary_operations ],
				[ PATTERN_expr_floor, handle_unary_operations ],
				[ PATTERN_expr_power, handle_binary_operations ],
				// 先乘除後加減
				[ PATTERN_expr_multiply_divide, handle_binary_operations ],
				[ PATTERN_expr_plus_minus, handle_binary_operations ],
				[ PATTERN_expr_round, handle_binary_operations ],
				[ PATTERN_expr_binary_operations, handle_binary_operations ],
				[ PATTERN_expr_and, handle_binary_operations ],
				[ PATTERN_expr_or, handle_binary_operations ],
				[ PATTERN_expr_unary_operations, handle_unary_operations ] ];
	})();

	// @see
	// [[mw:Help:Extension:ParserFunctions##expr]], [[mw:Help:Help:Calculation]]
	// https://github.com/wikimedia/mediawiki-extensions-ParserFunctions/blob/master/includes/ExprParser.php
	// https://gerrit.wikimedia.org/r/plugins/gitiles/mediawiki/extensions/ParserFunctions/+/refs/heads/master/includes/ExprParser.php
	// @see convert_MathML @ CeL.application.math
	function eval_expr(expression) {
		// console.trace(expression);
		expression = expression
		// 有時會出現註解。原因待查。
		// 去除註解。 Remove comments. "<!-- comment -->"
		.replace(/<\!--[\s\S]*?-->/g, '')
		// 去掉不起作用的元素。
		// .replace(/<nowiki\s*>[\s\S]*<\/nowiki>/g, '')
		// .replace(/<\/?nowiki(?:\s[^<>]*)?>/g, '')
		;

		var error_occurred;
		while (true) {
			var new_expression = expression;

			for (var index = 0; index < Pfunc_operations_queue.length; index++) {
				// operation_config: [ pattern, handler / operation ]
				var operation_config = Pfunc_operations_queue[index], handler = operation_config[1];
				new_expression = new_expression.replace(operation_config[0],
				//
				typeof handler === 'function' ? function() {
					var result = handler.apply(null, arguments);
					if (result instanceof wiki_API.wiki_error)
						error_occurred = result;
					return result;
				} : handler);
				if (error_occurred)
					return error_occurred;
			}

			if (new_expression === expression)
				break;

			// console.trace([ expression, new_expression ]);
			expression = new_expression;
		}

		expression = expression.trim();
		// console.trace([ expression, !isNaN(expression) ]);
		if (!isNaN(expression))
			return expression ? String(+expression) : '';

		// e.g., for {{#expr:pi}}
		var number = to_Number(expression);
		return number instanceof wiki_API.wiki_error ? number
		// : isNaN(number) ? expression
		: String(number);
	}

	// --------------------------------------------------------------------------------------------

	function wiki_date_to_String(date_value, format, options) {
		var session = wiki_API.session_of_options(options);
		var locale = wiki_API.site_name(session);

		var conversion = strftime.get_conversion(locale);
		if (!conversion) {
			locale = wiki_date_to_String.default_locale;
			conversion = strftime.get_conversion(locale);
		}

		var search_pattern = wiki_date_to_String.search_pattern[locale];
		if (!search_pattern) {
			search_pattern = wiki_date_to_String.search_pattern[locale] = new RegExp(
					'("[^"]*"|' + Object.keys(conversion).join('|') + ')', 'g');
		}

		// "Y" → "%Y"
		format = format.replace(search_pattern, function(all, conversion) {
			if (/^"/.test(conversion))
				return conversion;
			return '%' + conversion;
		});

		if (/\w/.test(format.replace(/%\w/g, ''))) {
			// 警告不能完全模擬的功能。
			// console.trace([ format, format.replace(/[-\s]/g, '') ]);
			return new wiki_API.wiki_error('NYI');
		}

		options = Object.assign(Object.clone(options), {
			locale : locale
		});

		// console.trace([ date_value, format, locale, options ]);
		return strftime(date_value, format, locale, options);
	}

	wiki_date_to_String.default_locale = 'enwiki';
	wiki_date_to_String.search_pattern = Object.create(null);

	var gettext_date = library_namespace.gettext.date;
	// https://www.mediawiki.org/wiki/Help:Extension:ParserFunctions##time
	// https://www.php.net/manual/en/datetimeimmutable.createfromformat.php
	strftime.set_conversion({
		Y : function(date_value) {
			return date_value.getUTCFullYear().pad(4);
		},
		y : function(date_value) {
			return date_value.getUTCYear().pad(2);
		},
		L : function(date_value) {
			var year = date_value.getUTCFullYear();
			return library_namespace.date.is_leap_year(year) ? 1 : 0;
		},

		n : function(date_value, options) {
			return 1 + date_value.getUTCMonth();
		},
		m : function(date_value, options) {
			return (1 + date_value.getUTCMonth()).pad(2);
		},
		F : function(date_value, options) {
			var session = wiki_API.session_of_options(options);
			var language = session && session.language || wiki_API.language;
			if (language === 'zh' || language === 'ja') {
				return (1 + date_value.getUTCMonth()) + '月';
			}
			// @see month_name() @ CeL.application.locale
			return gettext_date.month(1 + date_value.getUTCMonth(), language
					|| 'en');
		},

		j : function(date_value, options) {
			return date_value.getUTCDate();
		},
		d : function(date_value, options) {
			return date_value.getUTCDate().pad(2);
		},

		H : function(date_value, options) {
			return date_value.getHours().pad(2);
		},

		i : function(date_value, options) {
			return date_value.getMinutes().pad(2);
		},

		s : function(date_value, options) {
			return date_value.getSeconds().pad(2);
		},

		c : function(date_value, options) {
			return (new Date).toISOString() + '+00:00';
		},
		U : function(date_value, options) {
			return date_value / 1000 | 0;
		}
	// others: TODO
	}, wiki_date_to_String.default_locale, {
		no_gettext : true
	});

	// --------------------------------------------------------------------------------------------

	var buggy_toLocaleString = (1234).toLocaleString('en') !== '1,234';
	if (false && buggy_toLocaleString) {
		// e.g., node.js 0.10
		library_namespace
				.warn('Number.prototype.toLocaleString() 有缺陷，{{FORMATNUM:}} 可能產生錯誤結果！');
	}

	var KEY_on_page_title_option = 'on_page_title';

	// 小數點, 千位分號
	var THOUSANDS_SEPARATOR = {
		de : '.',
		fr : ' ',
		en : ',',
		zh : ',',
		ISO : ' '
	}, DECIMAL_SEPARATOR = {
		de : ',',
		fr : ',',
		en : '.',
		ja : '.',
		zh : '.',
		ISO : '.' || ','
	};

	// https://en.wikipedia.org/wiki/Help:Conditional_expressions
	function evaluate_parser_function_token(options, template_depth_now) {
		var session = wiki_API.session_of_options(options);
		var token = this, allow_promise = session && options
				&& options.allow_promise;

		template_depth_now = get_template_depth_now_of_token(token,
				template_depth_now, options);

		/**
		 * 回傳尚未實作 (Not Yet Implemented) 訊息時使用。
		 * 
		 * @param {String}[reason]
		 *            出錯原因。
		 * @returns {Array}token
		 */
		function NYI(reason) {
			// delete token.expand;
			token.not_evaluated = reason || true;
			// token.skip_inner = true;
			if (!options) {
				return token;
			}

			// 標記並直接回傳，避免 evaluate_parsed() 重複呼叫。
			if (options.set_not_evaluated) {
				if (!options.elements_not_evaluated) {
					options.elements_not_evaluated = [];
				}
				options.elements_not_evaluated.push(token);
			}

			if (options.show_NYI_message) {
				var message_name = token.name;
				if (message_name === '#invoke') {
					message_name += ':' + token.module_name + '|'
							+ token.function_name;
				}
				var transclusion_message = '';
				var transclusion_from_page = options.transclusion_from_page;
				if (wiki_API.is_page_data(transclusion_from_page)) {
					transclusion_message = '（自 '
							+ wiki_API.title_link_of(transclusion_from_page)
							+ ' 嵌入）';
					// 已顯示的訊息。
					var showed_evaluate_messages = transclusion_from_page.showed_evaluate_messages;
					if (!showed_evaluate_messages) {
						showed_evaluate_messages = transclusion_from_page.showed_evaluate_messages = Object
								.create(null);
					}
					// 避免重複顯示訊息。
					if (showed_evaluate_messages[message_name]) {
						message_name = null;
					} else {
						showed_evaluate_messages[message_name] = true;
					}
				}
				if (message_name) {
					var token_string = token.toString();
					library_namespace.warn('evaluate_parser_function_token: '
							+ '尚未加入演算 {{' + message_name + '}} 的功能'
							+ transclusion_message + ': '
							+ (reason ? reason + ': ' : '')
							+ token_string.slice(0, 200)
							+ (token_string.length > 200 ? '...' : ''));
				}
				// Error.stackTraceLimit = Infinity;
				// console.trace(options);
				// console.trace(token);
				// Error.stackTraceLimit = 10;
			}

			return token;
		}

		function get_parameter(NO) {
			// var is_parser_function = token.name.startsWith('#');
			var parameter =
			// is_parser_function ? token.parameters[NO] :
			// token.parameters[NO] === token[NO + 1]
			token[NO];
			// console.trace([ parameter, '' + token, token ]);

			// if (parameter === 0) return '0';
			return parameter || '';
		}

		function value_to_String(value, allow_thenable, as_key) {
			// show_stack_length();
			function filter_tokens(value) {
				if (!Array.isArray(value)) {
					return return_parameter(value);
				}

				// console.trace([ '' + value, '' + token, token ]);
				// console.trace([ value, '' + token, token ]);
				// console.trace(value);
				var promise = for_each_subelement.call(value, function(token) {
					if (token.type === 'comment')
						return for_each_subelement.remove_token;

					if (token.type === 'magic_word_function') {
						return evaluate_magic_word_function(token, options,
								template_depth_now);
					}
				}, {
					modify : true
				});

				if (!as_key) {
					return library_namespace.is_thenable(promise) ? promise
							.then(return_parameter) : return_parameter(value);
				}

				if (library_namespace.is_thenable(promise)) {
					promise = promise.then(function(value) {
						return filter_tokens_for_key(value);
					});
					return promise;
				}
				return filter_tokens_for_key(value);
			}

			function filter_tokens_for_key(value) {
				var promise = for_each_subelement.call(value, function(token) {
					var extensiontag_hash = session
							&& session.configurations.extensiontag_hash
							|| wiki_API.wiki_extensiontags;

					if (token.type in {
						tag : true,
						tag_single : true
					} && token.tag.toLowerCase() in extensiontag_hash) {
						value.has_extensiontag = true;
						return for_each_subelement.exit;
					}
				});

				return library_namespace.is_thenable(promise) ? promise
						.then(return_parameter) : return_parameter(value);
			}

			function return_parameter(value) {
				if (value && value.has_extensiontag)
					return value;

				value = String(value || value === 0 ? value : '');
				// console.trace([ '' + token, token, value ]);
				// var is_parser_function = token.name.startsWith('#');
				// if (!is_parser_function)
				value = value.trim();
				return value;
			}

			// console.trace(value);
			// 此處 expand_transclusion() 可能需用上
			// options.latest_template_token_expanded。
			var _value =
			// /[{}]/.test(value) &&
			expand_transclusion(value, options, template_depth_now);
			if (library_namespace.is_thenable(_value)) {
				value = _value.then(filter_tokens);
			} else {
				// console.trace(_value);
				value = filter_tokens(_value);
			}

			if ((!options || !options.allow_promise)
					&& library_namespace.is_thenable(value)) {
				library_namespace.debug(
						'未允許 thenable，但 expand_transclusion() 取得 Promise！\n'
								+ String(value).slice(0, 200), 1,
						'value_to_String');
			}
			return value;
		}

		function get_parameter_String(NO, allow_thenable, as_key) {
			return value_to_String(get_parameter(NO), allow_thenable, as_key);
		}

		// 只檢查 token.parameters[1] 有非空即可，不必解開所有內容。
		function is_non_empty_parameter(NO, allow_thenable, as_key) {
			var has_content, need_full_test;
			function test_content(token) {
				if (!token) {
					return;
				}

				if (typeof token === 'string') {
					if (!has_content)
						has_content = !!token.trim();
					return has_content;
				}

				switch (token.type) {
				case 'plain':
					return token.some(test_content);

				case 'magic_word_function':
				case 'transclusion':
					need_full_test = true;
					return;

				case 'link':
					if (!has_content) {
						var content = test_content(token[2] || token[0]
								|| token[1]);
						if (!has_content && content)
							has_content = content;
					}
					return has_content;

				case 'namespaced_title':
					return test_content(token[0]);

				}

				need_full_test = true;
			}

			var parameter = get_parameter(NO);
			if (Array.isArray(parameter))
				parameter.some(test_content);
			else
				test_content(parameter);
			if (has_content)
				return has_content;

			if (need_full_test)
				return value_to_String(parameter, allow_thenable, as_key);
		}

		function general_handle_eval(handle_eval, _options) {
			var arg_list = [], has_thenable;
			var index = _options && _options.start_index || 1;
			var index_end = (index - 1)
					+ (/* arg_count */handle_eval.length || 1);

			for (; index <= index_end; index++) {
				var value = _options && _options.test_non_empty ? is_non_empty_parameter(index)
						: get_parameter_String(index, true, _options
								&& _options.as_key);
				arg_list.push(value);
				has_thenable = has_thenable
						|| library_namespace.is_thenable(value);
			}

			if (has_thenable) {
				if (false && !allow_promise) {
					return NYI();
				}
				return Promise.all(arg_list).then(function(result) {
					return handle_eval.apply(null, result);
				});
			}
			return handle_eval.apply(null, arg_list);
		}

		// --------------------------------------------------------------------

		function get_page_data() {
			if (options
					&& wiki_API.is_page_data(options[KEY_on_page_title_option])) {
				return options[KEY_on_page_title_option];
			}
		}

		function get_page_revision() {
			var page_data = get_page_data();
			if (!page_data)
				return;
			var revision = wiki_API.content_of.revision(page_data);
			return revision;
		}

		function get_page_title(remove_namespace, title) {
			if (title === undefined)
				title = get_parameter_String(1);
			if (!title && options) {
				// [[mw:Help:Magic words#Page names]]
				title = options[KEY_on_page_title_option]
				//
				|| options.transclusion_from_page;
			}
			if (wiki_API.PATTERN_invalid_page_name_characters.test(title)) {
				// e.g., `{{PAGENAME:{{safesubst:#if:|{{{}}}|t}}}}`
				return title;
			}
			title = wiki_API.normalize_title(title, options) || '';
			return remove_namespace ? wiki_API.remove_namespace(title, options)
					: title;
		}

		function get_interface_message(message_id) {
			// console.trace(message_id);
			if (!message_id || !(message_id = String(message_id).trim()))
				return message_id;
			if (!session.interface_messages)
				session.interface_messages = new Map;
			if (session.interface_messages.has(message_id))
				return session.interface_messages.get(message_id);

			return new Promise(function(resolve, reject) {
				/**
				 * <code>
				[[w:en:WP:MWN#Technical details]]
				The difference between {{MediaWiki:}} and {{int:}} is that {{MediaWiki:}} transcludes using the default language of the Wiki (i.e. English), whereas {{int:}} transcludes using the language set by the user's preferences.
				</code>
				 */
				session.page('MediaWiki:' + message_id, function(page_data,
						error) {
					if (false && error) {
						reject(error);
						return;
					}
					var content = library_namespace.HTML_to_Unicode(!error
							&& wiki_API.content_of(page_data)
							|| ('⧼' + page_data.title + '⧽'));
					library_namespace.info(
					//
					'get_interface_message: Cache interface message: ['
							+ message_id + '] = ' + JSON.stringify(content));
					session.interface_messages.set(message_id, content);
					resolve(content);
				});
			});
		}

		function reparse_token_name(name) {
			// 避免汙染。
			// console.trace(token.toString());
			token = wiki_API.parse(token.toString(), options);
			token[0] = name + ':';
			// console.trace(token.toString());
			token = wiki_API.parse(token.toString(), options);
			if (Array.isArray(token.name)) {
				token.name.evaluated = true;
			}
			// console.trace(token);
			return evaluate_parser_function_token.call(token, options,
					template_depth_now);
		}

		function check_token_key(attribute_name, setter) {
			var token_key = token[attribute_name];
			if (!Array.isArray(token_key) || token_key.evaluated) {
				return;
			}

			function set_attribute(key) {
				if (Array.isArray(key)) {
					// 避免循環設定。
					key.evaluated = true;
				} else if (typeof key === 'string') {
					key = key.trim();
				}
				token[attribute_name] = key;
			}

			var promise = wiki_API.parse
					.wiki_element_to_key(expand_transclusion(token_key,
							options, template_depth_now), options);
			if (library_namespace.is_thenable(promise)) {
				if (setter)
					return promise.then(setter);
				return promise.then(set_attribute).then(
						evaluate_parser_function_token.bind(token, options,
								template_depth_now));
			}
			// console.trace(promise);
			if (setter) {
				return setter(promise);
			}
			set_attribute(promise);
		}

		function fullurl(url, query) {
			var general = session && session.latest_site_configurations
					&& session.latest_site_configurations.general;
			url = encodeURI(url);
			url = query ? (general ? general.script : '/w/index.php')
					+ '?title=' + url + '&' + query
					: (general ? general.articlepath : '/wiki/$1').replace(
							'$1', url);
			var server = general && general.server;
			if (!server) {
				server = session.API_URL.match(/^.*?(\/\/[^\/]+)/);
				server = server && server[1] || '';
			}
			return server + url;
		}

		// TODO: https://www.mediawiki.org/wiki/Manual:PAGENAMEE_encoding
		function PAGENAMEE_encoding(page_title) {
			if (!token.name.endsWith('EE'))
				return page_title;
			return encodeURI(page_title.replace(/ /g, '_'));
		}

		// --------------------------------------------------------------------

		if (Array.isArray(token.name) && !token.name.evaluated) {
			return check_token_key('name', reparse_token_name);
		}

		// All (token.name)s MUST in default_magic_words_hash
		// @ CeL.application.net.wiki.parser.wikitext
		switch (token.name) {

		// @see prefix_page_name(page_name) @ CeL.application.net.wiki.namespace
		case '!':
			// '{{!}}' → '|'
			return '|';

		case '=':
			// '{{=}}' → '='
			return '=';

			// ----------------------------------------------------------------

		case 'SHORTDESC':
			// {{SHORTDESC:description}}
			return '';

			// ----------------------------------------------------------------

		case '#len':
			// {{#len:string}}

			// TODO: args such as <nowiki> and other tag extensions will always
			// have a length of zero, since their content is hidden from the
			// parser.
			return general_handle_eval(function(string) {
				return string.length;
			});

		case '#sub':
			// {{#sub:string|start|length}}
			return general_handle_eval(function(string, start, length) {
				return length ? string.substring(start, length) : string
						.slice(start);
			});

		case 'LC':
			return general_handle_eval(function(string) {
				return string.toLowerCase();
			});

		case 'UC':
			return general_handle_eval(function(string) {
				return string.toUpperCase();
			});

		case 'LCFIRST':
			return general_handle_eval(function(string) {
				return string.replace(/^./, function(fc) {
					return fc.toLowerCase();
				});
			});

		case 'UCFIRST':
			return general_handle_eval(function(string) {
				return string.replace(/^./, function(fc) {
					return fc.toUpperCase();
				});
			});

		case 'PADLEFT':
			return general_handle_eval(function(string, length, padString) {
				return string.padStart(length, padString || '0');
			});

		case 'PADRIGHT':
			return general_handle_eval(function(string, length, padString) {
				return string.padEnd(length, padString || '0');
			});

			// ----------------------------------------------------------------

		case 'CONTENTLANGUAGE':
			// e.g, 'zh', 'en', 'ja'
			var language = session && session.language || wiki_API.language;
			return language;

		case 'FORMATNUM':
			// [[mw:Help:Magic_words#Formatting]]
			return general_handle_eval(function(number, type) {
				if (type === 'LOSSLESS') {
					return number;
				}

				var matched = number.match(/^([\s\S]+?)\.(.+)?$/)
						|| number.match(/^([\d,]+?)(?:\.(\d*))?$/);
				if (!matched) {
					// e.g.,
					// '{{formatnum:abs({{#invoke:String|str_find|source=Wikipedia:互助客栈/其他|:}})-1}}'
					return NYI();
				}

				// TODO: 此為有缺陷的極精簡版。
				if (type === 'R' || type === 'NOSEP') {
					return number.replace(/,/g, '');
				}

				var thousands_separator = session
						&& THOUSANDS_SEPARATOR[session.language]
						|| THOUSANDS_SEPARATOR[wiki_API.language]
						|| THOUSANDS_SEPARATOR.ISO;
				var decimal_separator = session
						&& DECIMAL_SEPARATOR[session.language]
						|| DECIMAL_SEPARATOR[wiki_API.language]
						|| DECIMAL_SEPARATOR.ISO;
				if (false && !buggy_toLocaleString)
					return (+matched[1]).toLocaleString('en')
							+ (matched[2] ? decimal_separator + matched[2] : '');
				// digits
				// matched[1] maybe null
				matched[1] = (matched[1] || '').chars();
				for (var index = matched[1].length, numbers = 0; index > 0; index--) {
					if (!/^\d$/.test(matched[1][index])) {
						numbers = 0;
					} else if (++numbers === 3) {
						matched[1].splice(index, 0, thousands_separator);
						numbers = 0;
					}
				}
				return matched[1].join('')
						+ (matched[2] ? decimal_separator + matched[2] : '');
			});

			// ----------------------------------------------------------------

			// [[mw:Help:Magic words#Date and time]]

		case 'CURRENTYEAR':
			return (new Date).getUTCFullYear();

		case 'CURRENTMONTH':
			return ((new Date).getUTCMonth() + 1).toString().padStart(2, 0);

		case 'CURRENTMONTH1':
			return (new Date).getUTCMonth() + 1;

		case 'CURRENTDAY':
			return (new Date).getUTCDate();

		case 'CURRENTDAY2':
			return (new Date).getUTCDate().toString().padStart(2, 0);

		case 'CURRENTDAY':
			return (new Date).getUTCDate();

		case 'CURRENTDOW':
			return (new Date).getUTCDay();

		case 'CURRENTDAYNAME':
			// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/toLocaleDateString
			return (new Date).toLocaleDateString(undefined, {
				// timeZone : 'UTC',
				weekday : 'long'
			});

		case 'CURRENTHOUR':
			return (new Date).getUTCHours().toString().padStart(2, 0);

		case 'CURRENTTIME':
			return (new Date).getUTCHours().toString().padStart(2, 0) + ':'
					+ (new Date).getUTCMinutes().toString().padStart(2, 0);

		case 'CURRENTWEEK':
			return (new Date).format('%W');

		case 'CURRENTTIMESTAMP':
			return (new Date).toISOString().replace(/[\-:TZ]/g, '').replace(
					/\.\d+$/, '');

		case '#dateformat':
		case '#formatdate':
			return general_handle_eval(function(_date, type) {
				var date = new Date(_date + ' UTC');
				// console.trace([ _date, date, type ]);

				// TODO: 此為有缺陷的極精簡版。
				switch (type) {
				case 'ISO 8601':
					return date.format('%Y-%2m-%2d', {
						zone : 0
					});

				case 'ymd':
					type = '%Y %B %d';
					break;

				case 'dmy':
					type = '%d %B %Y';
					break;

				case 'mdy':
					type = '%B %d, %Y';
					break;

				default:
					// TODO: 未指定日期格式時，會自動判別，並且輸出格式化過的完整日期。
					return _date;
				}
				return date.format({
					format : type,
					zone : 0,
					locale : 'en'
				});
			});

		case '#time':
			// https://www.mediawiki.org/wiki/Help:Extension:ParserFunctions##time
			// {{#time: format string | date/time object | language code | local
			// }}
			return general_handle_eval(function(format_string, date_object) {
				var date;
				// The date/time object can be in any format accepted by PHP's
				// strtotime() https://www.php.net/function.strtotime
				if (!date_object || date_object === 'now'
						|| date_object === 'today') {
					date = new Date;
				} else {
					date = new Date(date_object + ' UTC');
					if (!date) {
						return new wiki_API.wiki_error('Error: Invalid time.');
					}
					date = new Date(date);
				}
				// console.trace([ date_object, new Date(date) ]);
				try {
					date = wiki_date_to_String(date, format_string, options);
				} catch (e) {
					console.trace([ date, format_string, options ]);
					throw e;
				}
				if (date instanceof wiki_API.wiki_error)
					return NYI();
				return date;
			});

			// ----------------------------------------------------------------

		case '#if':
			return general_handle_eval(function(condition_is_non_empty) {
				// console.trace(condition_is_non_empty);
				return general_handle_eval(function(result) {
					// console.trace(result);
					result = wiki_API.trim_token(result);
					// console.trace(result);
					return result;
				}, {
					start_index : condition_is_non_empty ? 2 : 3
				});
			}, {
				test_non_empty : true
			});

		case '#ifeq':
			return general_handle_eval(function(string_1, string_2) {
				return general_handle_eval(function(result) {
					// console.trace(result);
					result = wiki_API.trim_token(result);
					// console.trace(result);
					return result;
				}, {
					start_index : string_1 === string_2
					//
					|| (!/^\d+$/.test(string_1)
					//
					|| string_1 < Number.MAX_SAFE_INTEGER)
							&& +string_1 === +string_2 ? 3 : 4
				});
			});

		case '#ifexist':
			return general_handle_eval(function(page_title) {
				page_title = session.normalize_title(page_title);
				if (is_invalid_page_title(page_title)) {
					return get_parameter_String(3, true);
				}

				if (session && session.last_page
				// use cache
				&& session.last_page.title === page_title) {
					return get_parameter_String(wiki_API.content_of
							.page_exists(session.last_page) ? 2 : 3, true);
				}

				return new Promise(function(resolve, reject) {
					// console.trace([ page_title, token.toString() ]);

					// [[w:zh:Wikipedia:互助客栈/技术#不蓝不绿的绿链问题]]
					// #ifexist 標題自動簡繁重定向
					// https://gerrit.wikimedia.org/g/mediawiki/extensions/ParserFunctions/+/b5fbdc5/includes/ParserFunctions.php#350
					// function ifexistInternal()
					(session || wiki_API).page(page_title, function(page_data,
							error) {
						if (error) {
							// console.trace(error);
							reject(error);
							return get_parameter_String(3, true);
						}

						// console.trace(page_data);
						if (!page_data) {
							console.error(token.toString());
						}

						resolve(get_parameter_String(wiki_API.content_of
								.page_exists(page_data) ? 2 : 3, true));
					}, /* ifexist_page_options */{
						prop : ''
					});
				});
			});

			// ----------------------------------------------------------------

		case '#expr':
			return general_handle_eval(eval_expr);

		case '#ifexpr':
			return general_handle_eval(function(expression) {
				expression = eval_expr(expression);
				if (expression instanceof wiki_API.wiki_error)
					return expression.toString();

				return general_handle_eval(function(result) {
					return wiki_API.trim_token(result);
				}, {
					start_index : expression && expression !== '0' ? 2 : 3
				});
			});

		case '#iferror':
			// https://www.mediawiki.org/wiki/Help:Extension:ParserFunctions##iferror
			return general_handle_eval(function(message) {
				var has_error = wiki_API.wiki_error.has_error(message, options);
				return general_handle_eval(function(result) {
					return wiki_API.trim_token(result || !has_error
							&& message.toString() || '');
				}, {
					start_index : has_error ? 2 : 3
				});
			});

			// ----------------------------------------------------------------

		case '#switch':
			// https://en.wikipedia.org/wiki/Help:Switch_parser_function
			return general_handle_eval(function(key) {
				var default_value = '', default_value_candidate, promise = [];
				for (var index = 2, found; index < token.length; index++) {
					// var parameter = get_parameter_String(index);
					var parameter = token[index];
					if ('value' in parameter) {
						default_value_candidate = null;
						// assert: 'key=value'
						if (typeof parameter.key !== 'number') {
							parameter.key = value_to_String(parameter.key,
									true, true);
						}
						var value = value_to_String(parameter.value, true);
						if (library_namespace.is_thenable(value)
						// e.g., {{{{{|safesubst:}}}#switch: {{{1}}}|...}}
						// @ [[Template:台北捷運色彩]]
						&& options.mode === 'PST') {
							value = parameter.value;
						}
						if (found || key === parameter.key) {
							if (library_namespace.is_thenable(value)) {
								return value.then(function(value) {
									return wiki_API.trim_token(value);
								});
							}
							return wiki_API.trim_token(value);
						}
						if (parameter.key === '#default') {
							default_value = value;
						}
						// 盡可能拖延 .is_thenable() 的判斷，假如能找得到就不管是否有解析不了的 token。
						if (library_namespace.is_thenable(parameter.key)) {
							promise.push(parameter.key);
						}
					} else {
						// assert: 'value'
						default_value_candidate = index;
						parameter = get_parameter_String(index, true);
						if (key === parameter) {
							found = true;
						}
						if (library_namespace.is_thenable(parameter)) {
							promise.push(parameter);
						}
					}
				}

				// 沒有相符的 key。在有 promise 的情況下，這邊解析出的結果可能有誤。
				if (typeof default_value_candidate === 'number') {
					default_value = get_parameter_String(
							default_value_candidate, true);
				}
				if (library_namespace.is_thenable(default_value)
				// || promise.length > 0
				) {
					return default_value.then(function(value) {
						return wiki_API.trim_token(value);
					});
				}
				default_value = wiki_API.trim_token(default_value);
				// typeof default_value: string
				// default_value = wiki_API.parse(default_value, options);
				return default_value;
			});

			// ----------------------------------------------------------------

		case '#language':
			if (typeof Intl !== 'object' || !Intl.DisplayNames) {
				return NYI('No valid Intl.');
			}
			// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DisplayNames#examples
			// Language Display Names
			return general_handle_eval(function(locales, code) {
				locales = locales || session && session.language
						|| wiki_API.language;
				try {
					var languageNames = new Intl.DisplayNames(
					//
					[ code || locales ], {
						type : 'language'
					});
					return languageNames.of(locales);
				} catch (e) {
					library_namespace.error('evaluate_parser_function_token: '
							+ 'Intl.DisplayNames() error: ' + e);
					console.trace([ locales, code, languageNames,
							token.toString() ]);
					return library_namespace.gettext
							&& library_namespace.gettext.get_alias(locales)
							|| NYI('Intl.DisplayNames() error: ' + e);
				}
			});

			// ----------------------------------------------------------------

			// https://www.mediawiki.org/wiki/Help:Magic_words#URL_data
			// https://www.mediawiki.org/wiki/Manual:PAGENAMEE_encoding#Encodings_compared

		case 'URLENCODE':
			// TODO: https://www.mediawiki.org/wiki/Manual:PAGENAMEE_encoding
			return general_handle_eval(encodeURI);

		case 'ANCHORENCODE':
			return general_handle_eval(function(string) {
				return wiki_API.wikitext_to_plain_text(
				// {{anchorencode:A[[B]]C/D}} === encodeURI('ABC/D')
				// {{anchorencode:A[B]C/D}} === encodeURI('A[B]C/D')
				string).split('\n')
				//
				.map(function(piece, index, list) {
					piece = piece
					// Invalid chars
					.replace(/[\[\]]/g, '')
					// 多空格會被轉成單一 "_"。
					.replace(/[\s_]+/g, '_');
					if (false && index !== list.length - 1) {
						// e.g., "A _\n _ \n _b"
						piece = piece.replace(/_/g, '&#95;');
					}
					return piece;
				}).join('_');
			});

		case 'LOCALURL':
			if (!session || !session.latest_site_configurations)
				return NYI();
			return general_handle_eval(function(url, query) {
				return session.latest_site_configurations.general.server
						+ fullurl(url, query);
			});

		case 'FULLURL':
			return general_handle_eval(fullurl);

			// TODO:
			// case 'CANONICALURL':
			// case 'FILEPATH':

		case '#isbn':
			return general_handle_eval(function(key) {
				// console.trace(key);
				key = key.toString().replace(/-/g, '');
				// https://www.mediawiki.org/wiki/Help:Magic_words#isbn
				return '[[Special:BookSources/' + key + ']]';
				var parsed = wiki_API.parse('[[Special:BookSources/' + key
						+ ']]', options);
				return parsed;
			}, {
				as_key : true
			});

		case '#speciale':
		case '#special':
			// TODO: 尚未完善。
			return general_handle_eval(function(page_title) {
				var specialpagealiases = session
						&& session.latest_site_configurations
						&& session.latest_site_configurations.specialpagealiases;
				if (Array.isArray(specialpagealiases)) {
					specialpagealiases.some(function(data) {
						var _page_title = page_title.toLowerCase();
						if (data.realname.toLowerCase() === _page_title
						//
						|| data.aliases.some(function(title) {
							return title.toLowerCase() === _page_title;
						})) {
							// page_title = data.realname;
							page_title = data.aliases[0];
							return true;
						}
					});
				}
				if (token.name === '#speciale')
					page_title = PAGENAMEE_encoding(page_title);
				return 'Special:' + page_title;
			});

			// TODO:
			// case '#interwikilink':
			// case '#interlanguagelink':

			// ----------------------------------------------------------------

		case 'FULLPAGENAME':
		case 'FULLPAGENAMEE':
			return PAGENAMEE_encoding(get_page_title());

		case 'PAGENAME':
		case 'PAGENAMEE':
			return PAGENAMEE_encoding(get_page_title(true));

		case 'BASEPAGENAME':
		case 'BASEPAGENAMEE':
			return PAGENAMEE_encoding(get_page_title(true).replace(/\/[^\/]+$/,
					''));

		case 'ROOTPAGENAME':
		case 'ROOTPAGENAMEE':
			return PAGENAMEE_encoding(get_page_title(true).replace(/\/.*$/, ''));

		case 'SUBPAGENAME':
		case 'SUBPAGENAMEE':
			return PAGENAMEE_encoding(get_page_title(true)
					.match(/([^\/]*)\/?$/)[1]);

		case 'SUBJECTPAGENAME':
		case 'SUBJECTPAGENAMEE':
		case 'ARTICLEPAGENAME':
		case 'ARTICLEPAGENAMEE':
			return PAGENAMEE_encoding(wiki_API.talk_page_to_main(
					get_page_title(), options));

		case 'TALKPAGENAME':
		case 'TALKPAGENAMEE':
			return PAGENAMEE_encoding(wiki_API.to_talk_page(get_page_title(),
					options));

		case '#titleparts':
			return general_handle_eval(function(title, end, start) {
				title = title.split('/');
				start = +start;
				start = start ? start > 0 ? start - 1 : start : 0;
				end = +end;
				end = end ? end > 0 ? start + end : end : 0;
				return (end ? title.slice(start, end) : title.slice(start))
						.join('/');
			});

		case '#rel2abs':
			return general_handle_eval(function(path, base_path) {
				base_path = (base_path || get_page_title(false, null)) + '/'
						+ path;
				path = library_namespace.simplify_path(base_path);
				if (/^[.\/]/.test(path)) {
					return new wiki_API.wiki_error(
							[
									// gettext_config:{"id":"error-invalid-depth-in-path-$1-(tried-to-access-a-node-above-the-root-node)"}
									'Error: Invalid depth in path: "%1" (tried to access a node above the root node).',
									JSON.stringify(base_path) ]);
				}
				return path.replace(/\/$/, '');
			});

			// ----------------------------------------------------------------

		case 'NUMBEROFPAGES':
		case 'NUMBEROFARTICLES':
		case 'NUMBEROFFILES':
		case 'NUMBEROFEDITS':
		case 'NUMBEROFUSERS':
		case 'NUMBEROFADMINS':
		case 'NUMBEROFACTIVEUSERS':
			// https://stackoverflow.com/questions/73223844/get-the-number-of-pages-in-a-mediawiki-wikipedia-namespace
			// https://phabricator.wikimedia.org/T312200
			var session = wiki_API.session_of_options(options);
			if (!session || !session.latest_site_configurations
					|| !session.latest_site_configurations.statistics) {
				return NYI();
			}
			var value = token.name.replace(/^NUMBEROF/, '').toLowerCase();
			if (value === 'files')
				value = 'images';
			value = session.latest_site_configurations.statistics[value];
			if (typeof value !== 'number' || !(value >= 0))
				return NYI();
			return value.toLocaleString('en');

			// ----------------------------------------------------------------

			// TODO:
			// case 'PAGESINCAT':

		case 'PAGEID':
			var page_data = get_page_data();
			if (!page_data)
				return NYI();
			// console.trace(page_data.pageid);
			return page_data.pageid;

		case 'PAGESIZE':
			return general_handle_eval(function(page_title) {
				var page_data = get_page_data();
				if (!page_data)
					return NYI();
				if (page_title !== page_data.title)
					return NYI();
				var wikitext = wiki_API.content_of(page_data);
				if (typeof wikitext !== 'string')
					return NYI();
				// console.trace(page_data.pageid);
				return wikitext.length;
			});

		case 'REVISIONID':
			if (!token.need_subst) {
				return token;
			}
			return /* NYI() */'-';
			var revision = get_page_revision();
			if (!revision || !revision.revid)
				return NYI();
			return revision.revid;

		case 'REVISIONUSER':
			if (!token.need_subst) {
				return token;
			}
			var user_and_date = options.detect_user_and_date_using_template;
			user_and_date = user_and_date
					&& get_user_and_date(user_and_date, options);
			if (user_and_date && user_and_date.user_name)
				return user_and_date.user_name;
			var revision = get_page_revision();
			if (!revision || !revision.user)
				return NYI();
			return revision.user;

		case 'REVISIONTIMESTAMP':
			if (!token.need_subst) {
				return token;
			}
			var revision = get_page_revision();
			if (!revision || !revision.timestamp)
				return NYI();
			return revision.timestamp.replace(/[\-:TZ]/g, '').replace(/\.\d+$/,
					'');

		case 'REVISIONDAY':
		case 'REVISIONDAY2':
		case 'REVISIONMONTH':
		case 'REVISIONYEAR':
			if (!token.need_subst) {
				return token;
			}
			var revision = get_page_revision();
			if (!revision || !revision.timestamp)
				return NYI();
			var matched = revision.timestamp.matche(/^(\d{4})-(\d{2})-(\d{2})/);
			if (!matched)
				return NYI();
			if (token.name === 'REVISIONYEAR')
				return matched[1];
			if (token.name === 'REVISIONMONTH')
				return matched[2];
			if (token.name === 'REVISIONDAY2')
				return matched[3];
			if (token.name === 'REVISIONDAY')
				return +matched[3];

			// ----------------------------------------------------------------

		case 'NS':
			return wiki_API.namespace(get_parameter_String(1), Object.assign({
				get_name : true
			}, options))
			// e.g., '{{ns:talk2}}'
			|| '[[:Template:Ns:' + get_parameter_String(1) + ']]';

			// [[mw:Help:Magic words#Namespaces]]

		case 'NAMESPACENUMBER':
			return wiki_API.namespace(get_page_title(), options);

		case 'NAMESPACE':
		case 'NAMESPACEE':
			return PAGENAMEE_encoding(wiki_API.namespace(get_page_title(),
					Object.assign(Object.clone(options), {
						get_name : true
					})));

		case 'SUBJECTSPACE':
		case 'SUBJECTSPACEE':
		case 'ARTICLESPACE':
		case 'ARTICLESPACEE':
			return PAGENAMEE_encoding(wiki_API.namespace(wiki_API
					.talk_page_to_main(get_page_title(), options), Object
					.assign(Object.clone(options), {
						get_name : true
					})));

		case 'TALKSPACE':
		case 'TALKSPACEE':
			return PAGENAMEE_encoding(wiki_API.namespace(wiki_API.to_talk_page(
					get_page_title(), options), Object.assign(Object
					.clone(options), {
				get_name : true
			})));

			// ----------------------------------------------------------------

		case 'SUBST':
		case 'SAFESUBST':
			if (!allow_promise) {
				return NYI();
			}
			var session = wiki_API.session_of_options(options);
			if (!session) {
				return NYI();
			}
			// @see expand_transclusion()
			var wikitext = token.toString().replace(/^({{)[^:]+:/, '$1');
			var parsed = wiki_API.parse(wikitext, options);
			if (!Array.isArray(parsed) || !(parsed.type in {
				'transclusion' : true,
				'magic_word_function' : true
			})) {
				library_namespace.error('evaluate_parser_function_token: '
						+ 'Not template: ' + wikitext);
			}
			// TODO: SAFESUBST:在模板包含對其他模板或解析器函數的呼叫時，允許遞歸替換。
			parsed.need_subst = true;
			if (token.template_depth_now >= 1)
				parsed.template_depth_now = token.template_depth_now;
			if (token.template_token_called) {
				// from expand_transclusion():
				// expanded_token.template_token_called = token;
				parsed.template_token_called = token.template_token_called;
			}
			// expand template
			if (parsed.type === 'magic_word_function') {
				parsed = evaluate_parsed(parsed, options, template_depth_now);
			} else {
				parsed = expand_transclusion(parsed, options,
						template_depth_now);
			}
			return parsed;

			// TODO:
			// case 'MSGNW':

			// ----------------------------------------------------------------

		case '#invoke':
			// console.trace(token);
			// normalize .module_name, .function_name
			/**
			 * e.g., <code>

			{{<!-- -->#<!-- -->in<!-- -->{{#if:1|voke}}<!-- -->:IP<!-- -->Address|is<!-- -->{{#if:1|Ip}}|8.8.8.8}}

			</code>
			 */
			var promise = check_token_key('module_name')
					|| check_token_key('function_name');
			if (promise)
				return promise;

			if (!token.expand && wiki_API.template_functions) {
				wiki_API.template_functions.adapt_function(token, null, null,
						options);
			}

			// console.trace(token);
			if (typeof token.expand === 'function') {
				var promise;
				// 可能已經改動，必須重新解析。
				// token = wiki_API.parse(token.toString(), options);
				try {
					// function expand_module_*
					promise = token.expand(
					//
					options.template_depth_now >= template_depth_now
					//
					? options : Object.assign(Object.clone(options), {
						template_depth_now : template_depth_now
					}), template_depth_now);
				} catch (e) {
					if (e && /NYI/.test(e.message))
						return NYI();
					// other errors should be thrown to upper level.
					throw e;
				}
				if (promise === undefined || promise === token) {
					return NYI();
				}
				if (library_namespace.is_thenable(promise)) {
					if (options.allow_promise) {
						promise = promise.then(function(result) {
							if (Array.isArray(result)) {
								result.template_depth_now
								//
								= template_depth_now + 1;
							}
							return result;
						});
						return promise;
					}

					library_namespace.error('evaluate_parser_function_token: '
							+ 'Need use async function to evaluate: ' + token);
					token.not_evaluated = true;
					return token;
				}
				if (!Array.isArray(promise)) {
					// e.g., wiki_API.wiki_error()
					promise = promise.toString();
				}
				token = wiki_API.parse(promise, options);
				if (Array.isArray(token)) {
					token.template_depth_now = template_depth_now + 1;
				}
				break;
			}
			return NYI();

			// ----------------------------------------------------------------

		case 'INT':
			// https://www.mediawiki.org/wiki/Help:Magic_words#Transclusion_modifiers
			// https://en.wikipedia.org/wiki/Help:Magic_words#Other
			var session = wiki_API.session_of_options(options);
			if (!session) {
				return NYI();
			}
			var page_title = get_parameter_String(1, true);
			page_title = library_namespace.is_thenable(page_title) ? page_title
					.then(get_interface_message)
					: get_interface_message(page_title);
			if (library_namespace.is_thenable(page_title) && !allow_promise) {
				return NYI();
			}
			return page_title;

			// ----------------------------------------------------------------

		case 'PLURAL':
			// assert: Has library_namespace.gettext()
			var check_plurality = function check_plurality(value) {
				var session = wiki_API.session_of_options(options);
				var language = session && session.language || wiki_API.language;
				// console.trace(token, value, language);
				value = library_namespace.gettext.adapt_plural('{{PLURAL:'
						+ value + '|2|3}}', [], language);
				// console.trace(value);
				value = get_parameter_String(+value, true);
				// console.trace(value);

				// value = wiki_API.parse(value, options);
				return value;
			};

			var value = get_parameter_String(1, true);
			if (library_namespace.is_thenable(value))
				return value.then(check_plurality);
			return check_plurality(value);

			// ----------------------------------------------------------------

		case '#tag':
			var attributes = [];
			for (var index = 1; index < token.length; index++) {
				var attribute = get_parameter_String(index, true);
				if (library_namespace.is_thenable(attribute)) {
					return NYI();
				}
				attributes.push(attribute);
			}

			// console.trace(attributes);
			var tag_name = attributes.shift();
			if (attributes.length === 0)
				return wiki_API.parse('<' + tag_name + '/>', options);

			var innerHTML = attributes.shift();
			var attributes_hash = Object.create(null);
			attributes.forEach(function(attribute) {
				var matched = attribute.match(/^([^=]*)=([\s\S]*)$/);
				if (!matched)
					return;
				matched[2] = matched[2].trim();
				if (matched[2].startsWith('"') && matched[2].endsWith('"')
						|| matched[2].startsWith("'")
						&& matched[2].endsWith("'")) {
					matched[2] = matched[2].slice(1, -1);
				}
				attributes_hash[matched[1].trim()] = matched[2];
			});
			attributes = [ tag_name ];
			for ( var attribute_name in attributes_hash) {
				attributes.push(attribute_name + '="'
						+ attributes_hash[attribute_name] + '"');
			}
			return wiki_API.parse('<' + attributes.join(' ') + '>' + innerHTML
					+ '</' + tag_name + '>', options);

			// ----------------------------------------------------------------

		default:
			return NYI();
		}

		// console.trace(token.toString());
		return expand_transclusion(token, options, template_depth_now);
	}

	// ------------------------------------------------------------------------

	// @see [[Module:Yesno]], [[Template:Yesno]]
	// YesNo()
	// 可以 `typeof CeL.wiki.Yesno(value) === 'boolean'` 判別為 valid value。
	function Yesno(value, default_value) {
		if (value === undefined)
			return;
		value = wiki_API.prefix_page_name(value).trim();
		if (/^(?:[0nf否关關]|no|false|off)$/i.test(value))
			return false;
		if (/^(?:[1yt是开開]|yes|true|on)$/i.test(value))
			return true;
		// 須注意有特別的元素時可能回傳整個字串!
		return default_value === undefined ? value : default_value;
	}

	// ------------------------------------------------------------------------

	// export 導出.
	// @static

	// CeL.wiki.*
	Object.assign(wiki_API, {
		repeatedly_expand_template_token : repeatedly_expand_template_token,

		expand_transclusion : expand_transclusion,

		evaluate_parser_function_token : evaluate_parser_function_token,

		Yesno : Yesno
	});

	// --------------------------------------------------------------------------------------------

	// 不設定(hook)本 module 之 namespace，僅執行 module code。
	return library_namespace.env.not_to_extend_keyword;
}
