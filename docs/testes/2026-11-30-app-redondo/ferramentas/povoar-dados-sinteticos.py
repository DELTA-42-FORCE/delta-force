"""Povoa a API local de desenvolvimento com dados SINTÉTICOS para as capturas."""

import json
import sys
import urllib.parse
import urllib.request

API = "http://127.0.0.1:8000"


def call(method, path, token=None, body=None, raw=None, headers=None):
    data = None
    hdrs = dict(headers or {})
    if token:
        hdrs["Authorization"] = f"Bearer {token}"
    if body is not None:
        data = json.dumps(body).encode()
        hdrs["Content-Type"] = "application/json"
    if raw is not None:
        data = raw
    request = urllib.request.Request(API + path, data=data, method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(request) as response:
            text = response.read()
            return json.loads(text) if text else None
    except urllib.error.HTTPError as error:
        print("ERRO", method, path, error.code, error.read()[:300], file=sys.stderr)
        raise


def pdf_bytes(label: str) -> bytes:
    content = f"BT /F1 18 Tf 72 720 Td ({label}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(content)).encode() + b" >>\nstream\n" + content + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = b"%PDF-1.4\n"
    offsets = []
    for index, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{index} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


def main() -> None:
    login = call(
        "POST",
        "/auth/login",
        body={"email": "proprietario@deltaforce-demo.com.br", "password": "SenhaSintetica#2026"},
    )
    token = login["session_token"]

    clients = [
        ("Maria Aparecida Souza", "maria.souza@deltaforce-demo.com.br",
         {"Telefone": "(92) 98111-2040", "CPF": "000.111.222-33", "Endereço": "Rua das Acácias, 120 — Manaus/AM"}),
        ("João Batista Ferreira", None, {"Telefone": "(92) 99222-3141"}),
        ("Rosana Lima de Oliveira", "rosana.lima@deltaforce-demo.com.br", {}),
        ("Carlos Henrique Prado Vasconcelos de Albuquerque", "carlos.prado@deltaforce-demo.com.br", {"Observação": "Prefere contato à tarde."}),
        ("Antônio Marcos Ribeiro", None, {}),
    ]
    ids = {}
    for name, email, profile in clients:
        created = call("POST", "/clients", token, {"display_name": name, "email": email, "profile_data": profile})
        ids[name] = created["id"]

    docs = {
        "Maria Aparecida Souza": [
            ("rg-frente-verso.pdf", "RG frente e verso", "Identidade", "received_regular"),
            ("comprovante-residencia.pdf", "Comprovante de residência", "Endereço", "pending"),
            ("certidao-antecedentes.pdf", "Certidão de antecedentes criminais", "Certidões", "incorrect_incomplete"),
            ("contrato-assinado.pdf", "Contrato assinado", "Contrato", "received_regular"),
            ("foto-3x4.pdf", None, None, None),
        ],
        "João Batista Ferreira": [
            ("cnh.pdf", "CNH", "Identidade", "pending"),
            ("certidao-nascimento.pdf", "Certidão de nascimento", "Certidões", "received_regular"),
        ],
        "Rosana Lima de Oliveira": [
            ("rg.pdf", "RG", "Identidade", "received_regular"),
        ],
    }
    for name, items in docs.items():
        for filename, title, category, status in items:
            headers = {"X-Delta-Document-Filename": urllib.parse.quote(filename), "Content-Type": "application/pdf"}
            if title:
                headers["X-Delta-Document-Title"] = urllib.parse.quote(title)
            if category:
                headers["X-Delta-Document-Category"] = urllib.parse.quote(category)
            stored = call("POST", f"/clients/{ids[name]}/documents", token, raw=pdf_bytes(title or filename), headers=headers)
            if status:
                call("PATCH", f"/clients/{ids[name]}/documents/{stored['id']}/status", token, {"status": status})

    # Contrato com 1 parcela paga e 1 vencida (sinal em 15/09/2026).
    maria = call("POST", f"/clients/{ids['Maria Aparecida Souza']}/contracts", token,
                 {"total_amount": "8000.00", "installment_count": 6, "signal_paid_on": "2026-09-15"})
    first = sorted(maria["installments"], key=lambda item: item["number"])[0]
    call("POST", f"/clients/{ids['Maria Aparecida Souza']}/contracts/{maria['id']}/installments/{first['id']}/payments",
         token, {"paid_on": "2026-10-15"})
    # Contrato em dia, com parcela vencendo nos próximos 30 dias.
    call("POST", f"/clients/{ids['João Batista Ferreira']}/contracts", token,
         {"total_amount": "5000.00", "installment_count": 3, "signal_paid_on": "2026-11-10"})
    # Contrato com duas parcelas vencidas.
    call("POST", f"/clients/{ids['Antônio Marcos Ribeiro']}/contracts", token,
         {"total_amount": "12000.00", "installment_count": 10, "signal_paid_on": "2026-08-20"})
    print("ok", len(ids), "clientes")


if __name__ == "__main__":
    main()
