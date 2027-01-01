import { afterEach, expect, it, vi } from "vitest";
import { workspaceClient } from "../src/lib/workspace";
import { createEmptyState } from "../src/lib/store";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const workspace = "owner-a";
const initial = {workspace, revision:0, role:"owner", snapshot:null, choices:[{workspace,role:"owner"}]};
function setup() {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch",fetchMock);
  return { fetchMock, client: workspaceClient(workspace,async () => "test-token") };
}
function ack(_:string, init:RequestInit) {
  const {params} = JSON.parse(String(init.body));
  return Response.json({workspace,operation:params.operation,revision:params.expected+1});
}

it("serializes owner writes and refuses stale revisions and further writes until refresh",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json(initial))
    .mockImplementationOnce(ack)
    .mockResolvedValueOnce(Response.json({workspace,revision:2,conflict:true}));
  const state=await client.load();
  const first=client.save(state);
  const second=client.save({...state});
  await first;
  await expect(second).rejects.toThrow("changed elsewhere");
  expect(JSON.parse(fetchMock.mock.calls[2]![1].body).params.expected).toBe(1);
  await expect(client.save({...state})).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
it("rejects another owner's data and never writes after a failed load",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json({...initial,workspace:"owner-b"}));
  await expect(client.load()).rejects.toThrow();
  await expect(client.save(createEmptyState())).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("does not upload sample sessions",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json(initial));
  await client.load();
  await expect(client.save(createEmptyState(true))).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("retries the identical operation after a lost acknowledgment",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json(initial))
    .mockRejectedValueOnce(Error("offline")).mockImplementationOnce(ack);
  const state=await client.load();
  await expect(client.save(state)).rejects.toThrow();
  await client.save(state);
  expect(fetchMock.mock.calls[1]![1].body).toBe(fetchMock.mock.calls[2]![1].body);
});
it("checks the selected client again before a handoff and discards pending responses on switch",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json(initial))
    .mockResolvedValueOnce(Response.json({...initial,role:"ca",revision:1,snapshot:createEmptyState()}));
  const state=await client.load();
  expect(state.version).toBe(1);
  await expect(client.fresh()).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const pending=client.load();
  client.close();
  await expect(pending).rejects.toThrow();
});

it("keeps an explicit reversal bound to its operation across retries",async()=>{
  const {fetchMock,client}=setup();
  fetchMock.mockResolvedValueOnce(Response.json(initial))
    .mockRejectedValueOnce(Error("offline")).mockImplementationOnce(ack);
  const state=await client.load();
  await expect(client.save(state,"receipt-1")).rejects.toThrow();
  await client.save(state,"receipt-1");
  expect(JSON.parse(fetchMock.mock.calls[2]![1].body).params.reversal).toBe("receipt-1");
  expect(fetchMock.mock.calls[2]![1].body).toBe(fetchMock.mock.calls[1]![1].body);
});
it("retains timeline event ids across the save",async()=>{
 const {fetchMock,client}=setup();
 fetchMock.mockResolvedValueOnce(Response.json(initial)).mockImplementationOnce(ack);
 const state=await client.load();
 await client.save(state,undefined,[{operationId:"op-abc",id:"op-abc:0",seq:0} as import("@/engine/history").HistoryEvent]);
 expect(JSON.parse(fetchMock.mock.calls[1]![1].body).params.events[0].id).toBe("op-abc:0");
});
