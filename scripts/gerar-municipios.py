"""Gera public/js/dados/municipios.js a partir de kelvins/municipios-brasileiros (json/municipios.json e json/estados.json).
Uso: python3 scripts/gerar-municipios.py CAMINHO_DO_REPOSITORIO   (só quando precisar atualizar a lista)."""
import json, sys, unicodedata
sem_acento = lambda t: unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()
b = sys.argv[1].rstrip('/') + '/json/'
mun = json.load(open(b + 'municipios.json', encoding='utf-8-sig'))
est = json.load(open(b + 'estados.json', encoding='utf-8-sig'))
uf = {e['codigo_uf']: e['uf'] for e in est}
por = {}
for m in mun:
    por.setdefault(uf[m['codigo_uf']], []).append([m['nome'], round(m['latitude'], 3), round(m['longitude'], 3)])
for k in por: por[k].sort(key=lambda x: sem_acento(x[0]))
out = ["// Municípios do Brasil com o ponto central de cada um (Pacote 64). Gerado por scripts/gerar-municipios.py; não editar à mão.",
       "// Fonte: IBGE (códigos e coordenadas), compilação kelvins/municipios-brasileiros, licença MIT.", "",
       "export const NOMES_DOS_ESTADOS = " + json.dumps({e['uf']: e['nome'] for e in sorted(est, key=lambda e: e['nome'])}, ensure_ascii=False) + ";", "",
       "/** UF -> [[nome, latitude, longitude], ...] em ordem alfabética. */", "export const MUNICIPIOS = {"]
for k in sorted(por): out.append(f"  {k}: " + json.dumps(por[k], ensure_ascii=False, separators=(',', ':')) + ",")
out.append("};")
open('public/js/dados/municipios.js', 'w').write("\n".join(out) + "\n")
