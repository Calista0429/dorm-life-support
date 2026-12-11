const page=await figma.getNodeByIdAsync('0:1');if(page?.type!=='PAGE')throw new Error('Target page missing');await figma.setCurrentPageAsync(page);
const fontFor=w=>({family:'Noto Sans SC',style:w>=600?'Bold':w>=500?'Medium':'Regular'});
for(const weight of [400,500,600])await figma.loadFontAsync(fontFor(weight));
const rgb=h=>({r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255});
const paint=h=>[{type:'SOLID',color:rgb(h)}];/**
 * createVariableCollection
 *
 * Creates a new Figma variable collection with the specified name and modes.
 * If `modeNames` has more than one entry, the first mode is renamed from
 * Figma's default "Mode 1" to the first name, and additional modes are added.
 *
 * @param {string} name - The display name of the collection (e.g. "Color", "Spacing").
 * @param {string[]} modeNames - Ordered list of mode names (e.g. ["Light", "Dark"] or ["Value"]).
 * @returns {Promise<{
 *   collection: VariableCollection,
 *   modeIds: Record<string, string>
 * }>}
 *   `modeIds` maps each mode name to its modeId string.
 */
async function createVariableCollection(name, modeNames) {
  if (!modeNames || modeNames.length === 0) {
    throw new Error('createVariableCollection: modeNames must have at least one entry.')
  }

  // Create the collection — Figma always creates it with one mode named "Mode 1".
  const collection = figma.variables.createVariableCollection(name)

  // modeIds accumulator
  const modeIds = {}

  // Rename the default first mode
  const defaultMode = collection.modes[0]
  collection.renameMode(defaultMode.modeId, modeNames[0])
  modeIds[modeNames[0]] = defaultMode.modeId

  // Add additional modes
  for (let i = 1; i < modeNames.length; i++) {
    const newModeId = collection.addMode(modeNames[i])
    modeIds[modeNames[i]] = newModeId
  }

  return { collection, modeIds }
}

/**
 * createSemanticTokens
 *
 * Creates a batch of Figma variables in the given collection, one per entry in
 * `tokenMap`. Supports raw values, variable alias references, code syntax, and
 * scopes. Returns a map of token name → Variable for use in subsequent steps.
 *
 * @param {VariableCollection} collection - The target variable collection.
 * @param {Record<string, string>} modeIds - Map of {modeName: modeId} from createVariableCollection.
 * @param {Array<{
 *   name: string,
 *   type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN' | 'TIMING' | 'EASING',
 *   values: Record<string, string | number | boolean | MotionEasing | {type: 'VARIABLE_ALIAS', id: string}>,
 *   scopes?: VariableScope[],
 *   codeSyntax?: {WEB?: string, ANDROID?: string, iOS?: string}
 * }>} tokenMap - Ordered list of token definitions.
 *   - `name`: Variable name using slash hierarchy (e.g. "color/bg/primary").
 *   - `type`: Figma variable type.
 *   - `values`: Map of {modeName: value}. Values can be raw (hex string for COLOR,
 *     number for FLOAT) or alias objects {type: 'VARIABLE_ALIAS', id: variableId}.
 *     For COLOR, raw values are accepted as hex strings ("#rrggbb" or "#rrggbbaa")
 *     and converted to {r, g, b, a} automatically.
 *   - `scopes`: Array of VariableScope strings. Omit to use [] (hidden/primitive).
 *   - `codeSyntax`: Platform code syntax strings. Omit to skip.
 * @returns {Promise<{variables: Record<string, Variable>}>}
 *   `variables` maps each token name to its created Variable object.
 */
async function createSemanticTokens(collection, modeIds, tokenMap) {
  const variables = {}

  for (const token of tokenMap) {
    // Create the variable
    const variable = figma.variables.createVariable(token.name, collection, token.type)

    // Set values for each mode
    for (const [modeName, rawValue] of Object.entries(token.values)) {
      const modeId = modeIds[modeName]
      if (!modeId) {
        throw new Error(
          `createSemanticTokens: mode "${modeName}" not found in modeIds for token "${token.name}". ` +
            `Available modes: ${Object.keys(modeIds).join(', ')}`,
        )
      }

      let value = rawValue

      // Convert hex strings to Figma RGBA for COLOR type
      if (token.type === 'COLOR' && typeof rawValue === 'string' && rawValue.startsWith('#')) {
        value = hexToFigmaColor(rawValue)
      }

      variable.setValueForMode(modeId, value)
    }

    // Set scopes (default: empty array = hidden from property pickers / primitives)
    variable.scopes = token.scopes || []

    // Set code syntax per platform
    if (token.codeSyntax) {
      if (token.codeSyntax.WEB) {
        variable.setVariableCodeSyntax('WEB', token.codeSyntax.WEB)
      }
      if (token.codeSyntax.ANDROID) {
        variable.setVariableCodeSyntax('ANDROID', token.codeSyntax.ANDROID)
      }
      if (token.codeSyntax.iOS) {
        variable.setVariableCodeSyntax('iOS', token.codeSyntax.iOS)
      }
    }

    variables[token.name] = variable
  }

  return { variables }
}

/**
 * Converts a hex color string to a Figma RGBA object.
 * Supports "#rgb", "#rrggbb", and "#rrggbbaa".
 *
 * @param {string} hex
 * @returns {{ r: number, g: number, b: number, a: number }}
 */
function hexToFigmaColor(hex) {
  let h = hex.replace('#', '')

  // Expand shorthand #rgb → #rrggbb
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('')
  }

  const r = parseInt(h.substring(0, 2), 16) / 255
  const g = parseInt(h.substring(2, 4), 16) / 255
  const b = parseInt(h.substring(4, 6), 16) / 255
  const a = h.length === 8 ? parseInt(h.substring(6, 8), 16) / 255 : 1

  return { r, g, b, a }
}

if(page.children.length)throw new Error('Import expects inspected empty page');
page.name='同舍 · 宿舍生活支持系统';
const primitive=await createVariableCollection('同舍 · 基础色',['Value']);
const semantic=await createVariableCollection('同舍 · 语义与布局',['Light']);
const base=await createSemanticTokens(primitive.collection,primitive.modeIds,[{"name":"palette/F5F7F4","type":"COLOR","values":{"Value":"#F5F7F4"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f5f7f4)"}},{"name":"palette/173C34","type":"COLOR","values":{"Value":"#173C34"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-173c34)"}},{"name":"palette/31574B","type":"COLOR","values":{"Value":"#31574B"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-31574b)"}},{"name":"palette/E6F1EA","type":"COLOR","values":{"Value":"#E6F1EA"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e6f1ea)"}},{"name":"palette/E5AC65","type":"COLOR","values":{"Value":"#E5AC65"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e5ac65)"}},{"name":"palette/FFFFFF","type":"COLOR","values":{"Value":"#FFFFFF"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-ffffff)"}},{"name":"palette/ACC3B9","type":"COLOR","values":{"Value":"#ACC3B9"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-acc3b9)"}},{"name":"palette/DBEADF","type":"COLOR","values":{"Value":"#DBEADF"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-dbeadf)"}},{"name":"palette/446354","type":"COLOR","values":{"Value":"#446354"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-446354)"}},{"name":"palette/537A64","type":"COLOR","values":{"Value":"#537A64"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-537a64)"}},{"name":"palette/E8F2EB","type":"COLOR","values":{"Value":"#E8F2EB"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e8f2eb)"}},{"name":"palette/26715C","type":"COLOR","values":{"Value":"#26715C"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-26715c)"}},{"name":"palette/68766F","type":"COLOR","values":{"Value":"#68766F"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-68766f)"}},{"name":"palette/23382F","type":"COLOR","values":{"Value":"#23382F"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-23382f)"}},{"name":"palette/E3E9E2","type":"COLOR","values":{"Value":"#E3E9E2"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e3e9e2)"}},{"name":"palette/A46114","type":"COLOR","values":{"Value":"#A46114"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-a46114)"}},{"name":"palette/B7483D","type":"COLOR","values":{"Value":"#B7483D"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-b7483d)"}},{"name":"palette/EFF2EF","type":"COLOR","values":{"Value":"#EFF2EF"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-eff2ef)"}},{"name":"palette/FCF2DE","type":"COLOR","values":{"Value":"#FCF2DE"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-fcf2de)"}},{"name":"palette/ECF2F8","type":"COLOR","values":{"Value":"#ECF2F8"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-ecf2f8)"}},{"name":"palette/426A91","type":"COLOR","values":{"Value":"#426A91"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-426a91)"}},{"name":"palette/FCECE8","type":"COLOR","values":{"Value":"#FCECE8"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-fcece8)"}},{"name":"palette/274C40","type":"COLOR","values":{"Value":"#274C40"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-274c40)"}},{"name":"palette/D5E4DA","type":"COLOR","values":{"Value":"#D5E4DA"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-d5e4da)"}},{"name":"palette/EACBA0","type":"COLOR","values":{"Value":"#EACBA0"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-eacba0)"}},{"name":"palette/35604F","type":"COLOR","values":{"Value":"#35604F"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-35604f)"}},{"name":"palette/3B5A4E","type":"COLOR","values":{"Value":"#3B5A4E"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-3b5a4e)"}},{"name":"palette/D7E6DD","type":"COLOR","values":{"Value":"#D7E6DD"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-d7e6dd)"}},{"name":"palette/D2E2D5","type":"COLOR","values":{"Value":"#D2E2D5"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-d2e2d5)"}},{"name":"palette/E9D6B7","type":"COLOR","values":{"Value":"#E9D6B7"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e9d6b7)"}},{"name":"palette/DCEADC","type":"COLOR","values":{"Value":"#DCEADC"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-dceadc)"}},{"name":"palette/F7F9F6","type":"COLOR","values":{"Value":"#F7F9F6"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f7f9f6)"}},{"name":"palette/F8FAF7","type":"COLOR","values":{"Value":"#F8FAF7"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f8faf7)"}},{"name":"palette/F7F8F3","type":"COLOR","values":{"Value":"#F7F8F3"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f7f8f3)"}},{"name":"palette/EDF1EB","type":"COLOR","values":{"Value":"#EDF1EB"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-edf1eb)"}},{"name":"palette/E7EDE7","type":"COLOR","values":{"Value":"#E7EDE7"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-e7ede7)"}},{"name":"palette/CAD7CE","type":"COLOR","values":{"Value":"#CAD7CE"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-cad7ce)"}},{"name":"palette/8AADA0","type":"COLOR","values":{"Value":"#8AADA0"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-8aada0)"}},{"name":"palette/7C9C90","type":"COLOR","values":{"Value":"#7C9C90"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-7c9c90)"}},{"name":"palette/F6F9F3","type":"COLOR","values":{"Value":"#F6F9F3"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f6f9f3)"}},{"name":"palette/81A48B","type":"COLOR","values":{"Value":"#81A48B"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-81a48b)"}},{"name":"palette/F0E2CE","type":"COLOR","values":{"Value":"#F0E2CE"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f0e2ce)"}},{"name":"palette/F3F5EE","type":"COLOR","values":{"Value":"#F3F5EE"},"scopes":[],"codeSyntax":{"WEB":"var(--palette-f3f5ee)"}}]);
const colorVariables={},variableIds=Object.values(base.variables).map(v=>v.id);
for(const [name,hex]of Object.entries({"bg":"#F5F7F4","paper":"#FFFFFF","nav":"#173C34","green":"#26715C","ink":"#23382F","muted":"#68766F","line":"#E3E9E2","mint":"#E8F2EB","amber":"#A46114","sand":"#FCF2DE","red":"#B7483D","rose":"#FCECE8","blue":"#426A91","ice":"#ECF2F8","gray":"#EFF2EF","white":"#FFFFFF","navMuted":"#ACC3B9","orange":"#E5AC65"})){
 const p=base.variables['palette/'+hex.slice(1)];if(!p)throw new Error('Missing primitive');
 const v=figma.variables.createVariable('color/'+name,semantic.collection,'COLOR');v.setValueForMode(semantic.modeIds.Light,{type:'VARIABLE_ALIAS',id:p.id});v.scopes=['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR'];v.setVariableCodeSyntax('WEB','var(--color-'+name+')');colorVariables[hex]=v.id;variableIds.push(v.id);
}
for(const [name,v]of Object.entries(base.variables)){const h='#'+name.split('/')[1];if(!colorVariables[h])colorVariables[h]=v.id;}
const radiusVariables={},spacingVariables={};
for(const val of [4,8,12,16,20,24,32,40,48]){const v=figma.variables.createVariable('spacing/'+val,semantic.collection,'FLOAT');v.setValueForMode(semantic.modeIds.Light,val);v.scopes=['GAP'];v.setVariableCodeSyntax('WEB','var(--space-'+val+')');spacingVariables[val]=v.id;variableIds.push(v.id);}
for(const val of [6,8,14]){const v=figma.variables.createVariable('radius/'+val,semantic.collection,'FLOAT');v.setValueForMode(semantic.modeIds.Light,val);v.scopes=['CORNER_RADIUS'];v.setVariableCodeSyntax('WEB','var(--radius-'+val+')');radiusVariables[val]=v.id;variableIds.push(v.id);}
const textStyles={};for(const [key,spec]of [["25-600-38",{"size":25,"weight":600,"lineHeight":38}],["11-400-17",{"size":11,"weight":400,"lineHeight":17}],["88-600-132",{"size":88,"weight":600,"lineHeight":132}],["34-500-51",{"size":34,"weight":500,"lineHeight":51}],["22-400-33",{"size":22,"weight":400,"lineHeight":33}],["24-500-36",{"size":24,"weight":500,"lineHeight":36}],["17-400-26",{"size":17,"weight":400,"lineHeight":26}],["15-400-23",{"size":15,"weight":400,"lineHeight":23}],["14-600-21",{"size":14,"weight":600,"lineHeight":21}],["14-400-21",{"size":14,"weight":400,"lineHeight":21}],["32-600-48",{"size":32,"weight":600,"lineHeight":48}],["19-600-29",{"size":19,"weight":600,"lineHeight":29}],["13-500-20",{"size":13,"weight":500,"lineHeight":20}],["28-600-42",{"size":28,"weight":600,"lineHeight":42}],["36-600-54",{"size":36,"weight":600,"lineHeight":54}],["12-400-18",{"size":12,"weight":400,"lineHeight":18}],["12-500-18",{"size":12,"weight":500,"lineHeight":18}],["14-500-21",{"size":14,"weight":500,"lineHeight":21}],["46-600-69",{"size":46,"weight":600,"lineHeight":69}],["18-400-27",{"size":18,"weight":400,"lineHeight":27}],["16-400-24",{"size":16,"weight":400,"lineHeight":24}],["94-600-141",{"size":94,"weight":600,"lineHeight":141}],["13-400-20",{"size":13,"weight":400,"lineHeight":20}],["34-600-51",{"size":34,"weight":600,"lineHeight":51}],["30-600-45",{"size":30,"weight":600,"lineHeight":45}],["21-600-32",{"size":21,"weight":600,"lineHeight":32}],["12-600-18",{"size":12,"weight":600,"lineHeight":18}],["16-600-24",{"size":16,"weight":600,"lineHeight":24}],["40-600-60",{"size":40,"weight":600,"lineHeight":60}],["18-600-27",{"size":18,"weight":600,"lineHeight":27}],["15-500-23",{"size":15,"weight":500,"lineHeight":23}],["13-600-20",{"size":13,"weight":600,"lineHeight":20}],["27-600-41",{"size":27,"weight":600,"lineHeight":41}],["38-600-57",{"size":38,"weight":600,"lineHeight":57}],["17-600-26",{"size":17,"weight":600,"lineHeight":26}],["42-600-63",{"size":42,"weight":600,"lineHeight":63}],["23-600-35",{"size":23,"weight":600,"lineHeight":35}],["26-600-39",{"size":26,"weight":600,"lineHeight":39}],["20-600-30",{"size":20,"weight":600,"lineHeight":30}],["10-400-15",{"size":10,"weight":400,"lineHeight":15}],["15-600-23",{"size":15,"weight":600,"lineHeight":23}],["54-600-81",{"size":54,"weight":600,"lineHeight":81}],["22-600-33",{"size":22,"weight":600,"lineHeight":33}],["11-500-17",{"size":11,"weight":500,"lineHeight":17}],["55-600-83",{"size":55,"weight":600,"lineHeight":83}]]){const s=figma.createTextStyle();s.name='同舍/字体/'+key;s.fontName=fontFor(spec.weight);s.fontSize=spec.size;s.lineHeight={unit:'PIXELS',value:spec.lineHeight};textStyles[key]=s.id;}
const groups={},createdNodeIds=[page.id];let y=80;
for(const [index,group]of ['设计规范','桌面端','手机端'].entries()){
 const count={"设计规范":3,"桌面端":30,"手机端":10}[group];const cols=group==='手机端'?6:3,cw=group==='手机端'?470:1520,ch=group==='手机端'?964:1120,rows=Math.ceil(count/cols);
 const n=figma.createSection();page.appendChild(n);n.name=String(index+1).padStart(2,'0')+' · '+group;n.x=80;n.y=y;n.resizeWithoutConstraints(cols*cw+80,rows*ch+100);n.fills=paint('#E7ECE6');groups[group]={id:n.id,cols,cw,ch};createdNodeIds.push(n.id);y+=rows*ch+260;
}
const library=figma.createSection();page.appendChild(library);library.name='04 · 可复用组件';library.x=80;library.y=y;library.resizeWithoutConstraints(6400,2400);library.fills=paint('#F5F7F4');createdNodeIds.push(library.id);
return {createdNodeIds,groups,libraryId:library.id,colorVariables,radiusVariables,spacingVariables,textStyles,variableIds,collectionIds:[primitive.collection.id,semantic.collection.id],components:{},screens:{},links:[],sourceCount:43};