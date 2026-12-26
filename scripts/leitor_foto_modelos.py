"""Prepara os dois modelos do leitor de painel do App Frota (js/leitor-foto.js).

Origem: PP-OCRv3 mobile (PaddleOCR, Apache-2.0), nos arquivos .onnx do pacote rapidocr-onnxruntime 1.2.3 do PyPI.
O que muda: o leitor só conhece os caracteres do teclado (o original tem 6.623, quase todos chineses) e os pesos são
guardados em 8 bits por canal, voltando a decimais quando o modelo abre. 13,1 MB viram cerca de 2,5 MB.

    pip install onnx rapidocr-onnxruntime==1.2.3
    python scripts/leitor_foto_modelos.py <pasta de saída>
"""
import gzip, hashlib, importlib.util, os, sys
import numpy as np, onnx
from onnx import helper, numpy_helper, TensorProto

ORIGEM = os.path.join(os.path.dirname(importlib.util.find_spec('rapidocr_onnxruntime').origin), 'models')
LETRAS = [c for c in '0123456789.,:-/°%' 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' 'abcdefghijklmnopqrstuvwxyz']


def constantes(g):
    return {n.output[0]: n for n in g.node if n.op_type == 'Constant'}


def valor(n):
    return numpy_helper.to_array(n.attribute[0].t)


def podar(m):
    """Deixa só as saídas de LETRAS (0 = vazio do CTC, última = espaço)."""
    chars = next(p.value for p in m.metadata_props if p.key == 'character').split('\n')
    usadas = [c for c in LETRAS if c in chars]
    pos = [0] + [chars.index(c) + 1 for c in usadas] + [len(chars) + 1]
    c = constantes(m.graph)
    for nome, eixo in (('linear_21.w_0', 1), ('linear_21.b_0', 0)):
        n = c[nome]
        n.attribute[0].t.CopyFrom(numpy_helper.from_array(np.take(valor(n), pos, axis=eixo).copy(), n.attribute[0].t.name))
    del m.metadata_props[:]
    m.graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(pos)
    return ''.join(usadas) + ' '


def oito_bits(m):
    g, novos = m.graph, []
    for n in g.node:
        v = valor(n) if n.op_type == 'Constant' else None
        if v is None or v.dtype != np.float32 or v.size < 512:
            novos.append(n); continue
        eixos = tuple(range(1, v.ndim)) if v.ndim == 4 else tuple(range(v.ndim - 1))
        esc = np.maximum(np.abs(v).max(axis=eixos, keepdims=True), 1e-12) / 127
        s = n.output[0]
        novos += [
            helper.make_node('Constant', [], [s + '_q'], value=numpy_helper.from_array(np.round(v / esc).astype(np.int8))),
            helper.make_node('Constant', [], [s + '_e'], value=numpy_helper.from_array(esc.astype(np.float32))),
            helper.make_node('Cast', [s + '_q'], [s + '_f'], to=TensorProto.FLOAT),
            helper.make_node('Mul', [s + '_f', s + '_e'], [s]),
        ]
    del g.node[:]
    g.node.extend(novos)


def main(saida):
    os.makedirs(saida, exist_ok=True)
    for origem, nome in (('ch_PP-OCRv3_det_infer.onnx', 'acha.onnx'), ('ch_PP-OCRv3_rec_infer.onnx', 'le.onnx')):
        m = onnx.load(os.path.join(ORIGEM, origem))
        if nome == 'le.onnx':
            print('LETRAS =', repr(podar(m)))
        oito_bits(m)
        onnx.checker.check_model(m)
        gz = gzip.compress(m.SerializeToString(), 9, mtime=0)
        open(os.path.join(saida, nome + '.gz'), 'wb').write(gz)
        print(nome + '.gz', len(gz), hashlib.sha256(gz).hexdigest())


if __name__ == '__main__':
    main(sys.argv[1])
