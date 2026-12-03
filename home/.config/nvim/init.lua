vim.g.mapleader = " "
vim.g.loaded_netrw = 1
vim.g.loaded_netrwPlugin = 1

vim.pack.add({
  "https://github.com/nvim-treesitter/nvim-treesitter",
  "https://github.com/MeanderingProgrammer/render-markdown.nvim",
  "https://github.com/neovim/nvim-lspconfig",
  "https://github.com/nvim-tree/nvim-web-devicons",
  "https://github.com/nvim-tree/nvim-tree.lua",
  "https://github.com/ibhagwan/fzf-lua",
  "https://github.com/folke/tokyonight.nvim",
})

vim.cmd.colorscheme("tokyonight-night")

require("nvim-treesitter").install({
  "bash", "css", "diff", "dockerfile", "git_config", "gitcommit", "gitignore",
  "go", "html", "javascript", "json", "kotlin", "lua", "markdown",
  "markdown_inline", "python", "sql", "toml", "tsx", "typescript", "yaml", "zsh",
})

vim.api.nvim_create_autocmd("FileType", {
  callback = function() pcall(vim.treesitter.start) end,
})

require("render-markdown").setup({})

vim.api.nvim_create_autocmd("FileType", {
  pattern = "zsh",
  callback = function() vim.bo.autocomplete = true end,
})

vim.lsp.config("lua_ls", {
  settings = { Lua = { diagnostics = { globals = { "vim" } } } },
})
vim.lsp.enable({ "bashls", "gopls", "lua_ls", "pyright", "ts_ls" })
vim.keymap.set("n", "gd", vim.lsp.buf.definition)

require("nvim-tree").setup({})
vim.keymap.set("n", "<leader>e", "<cmd>NvimTreeFindFileToggle<cr>")

local fzf = require("fzf-lua")
fzf.setup({})
vim.keymap.set("n", "<leader>f", fzf.files)
vim.keymap.set("n", "<leader>/", fzf.live_grep)
vim.keymap.set("n", "<leader>b", fzf.buffers)
vim.keymap.set("n", "<leader>s", fzf.lsp_document_symbols)
vim.keymap.set("n", "<leader>S", fzf.lsp_live_workspace_symbols)
